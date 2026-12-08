BEGIN;

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Timestamp maintenance ------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
    NEW.updated_at = pg_catalog.now();
    RETURN NEW;
END;
$$;

-- Supabase Auth -> public identity/profile ----------------------------------

CREATE TABLE IF NOT EXISTS public.users (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_unique
    ON public.users (lower(email))
    WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.profiles (
    id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
    full_name text NOT NULL DEFAULT '',
    avatar_url text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.sync_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    synced_name text;
    synced_avatar text;
BEGIN
    synced_name := coalesce(
        nullif(NEW.raw_user_meta_data ->> 'full_name', ''),
        nullif(NEW.raw_user_meta_data ->> 'name', ''),
        nullif(NEW.raw_user_meta_data ->> 'preferred_username', ''),
        nullif(pg_catalog.split_part(coalesce(NEW.email, ''), '@', 1), ''),
        ''
    );
    synced_avatar := coalesce(
        nullif(NEW.raw_user_meta_data ->> 'avatar_url', ''),
        nullif(NEW.raw_user_meta_data ->> 'picture', '')
    );

    INSERT INTO public.users (id, email, created_at, updated_at)
    VALUES (
        NEW.id,
        NEW.email,
        coalesce(NEW.created_at, pg_catalog.now()),
        pg_catalog.now()
    )
    ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        updated_at = pg_catalog.now();

    INSERT INTO public.profiles (id, full_name, avatar_url, created_at, updated_at)
    VALUES (
        NEW.id,
        synced_name,
        synced_avatar,
        coalesce(NEW.created_at, pg_catalog.now()),
        pg_catalog.now()
    )
    ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name,
        avatar_url = EXCLUDED.avatar_url,
        updated_at = pg_catalog.now();

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_auth_user() FROM PUBLIC;

DROP TRIGGER IF EXISTS on_auth_user_synced ON auth.users;
CREATE TRIGGER on_auth_user_synced
AFTER INSERT OR UPDATE OF email, raw_user_meta_data ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.sync_auth_user();

-- Backfill identities that existed before this migration.
INSERT INTO public.users (id, email, created_at, updated_at)
SELECT id, email, coalesce(created_at, now()), coalesce(updated_at, created_at, now())
FROM auth.users
ON CONFLICT (id) DO UPDATE
SET email = EXCLUDED.email,
    updated_at = EXCLUDED.updated_at;

INSERT INTO public.profiles (id, full_name, avatar_url, created_at, updated_at)
SELECT
    u.id,
    coalesce(
        nullif(u.raw_user_meta_data ->> 'full_name', ''),
        nullif(u.raw_user_meta_data ->> 'name', ''),
        nullif(u.raw_user_meta_data ->> 'preferred_username', ''),
        nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
        ''
    ),
    coalesce(
        nullif(u.raw_user_meta_data ->> 'avatar_url', ''),
        nullif(u.raw_user_meta_data ->> 'picture', '')
    ),
    coalesce(u.created_at, now()),
    coalesce(u.updated_at, u.created_at, now())
FROM auth.users AS u
ON CONFLICT (id) DO UPDATE
SET full_name = EXCLUDED.full_name,
    avatar_url = EXCLUDED.avatar_url,
    updated_at = EXCLUDED.updated_at;

-- Stores, reviews, and products ----------------------------------------------

CREATE TABLE IF NOT EXISTS public.stores (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
    description text,
    address text NOT NULL CHECK (char_length(btrim(address)) > 0),
    image_url text,
    location geography(Point, 4326) NOT NULL,
    rating_avg numeric(3,2) NOT NULL DEFAULT 0 CHECK (rating_avg BETWEEN 0 AND 5),
    rating_count integer NOT NULL DEFAULT 0 CHECK (rating_count >= 0),
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.store_reviews (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment text CHECK (comment IS NULL OR char_length(comment) <= 2000),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT store_reviews_unique_user_store UNIQUE (store_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
    category smallint NOT NULL CHECK (category BETWEEN 1 AND 10),
    name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 160),
    description text,
    price numeric(14,2) NOT NULL CHECK (price > 0),
    discount_percent numeric(5,2) NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 100),
    sizes text[] NOT NULL DEFAULT '{}',
    colors text[] NOT NULL DEFAULT '{}',
    stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
    photo_url text,
    dominant_color varchar(7) CHECK (dominant_color IS NULL OR dominant_color ~ '^#[0-9A-Fa-f]{6}$'),
    secondary_color varchar(7) CHECK (secondary_color IS NULL OR secondary_color ~ '^#[0-9A-Fa-f]{6}$'),
    extracted_colors jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(extracted_colors) = 'array'),
    fabric_texture_url text,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON COLUMN public.products.category IS
'1=kaos lengan pendek; 2=kaos lengan panjang; 3=celana panjang; 4=celana pendek; 5=sepatu; 6=rok panjang; 7=rok pendek; 8=kemeja lengan pendek; 9=kemeja lengan panjang; 10=jaket';
COMMENT ON COLUMN public.products.extracted_colors IS
'Array warna hasil ekstraksi vision, misalnya [{"hex":"#4169E1","ratio":0.62}].';
COMMENT ON COLUMN public.products.fabric_texture_url IS
'URL seamless pattern/tekstur motif kain hasil ekstraksi untuk template GLB.';

CREATE OR REPLACE FUNCTION public.recompute_store_rating(target_store_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
    -- Serialize recomputation per store to avoid stale aggregate writes.
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(target_store_id::text, 0)
    );

    UPDATE public.stores AS store
    SET rating_avg = aggregate.rating_avg,
        rating_count = aggregate.rating_count,
        updated_at = pg_catalog.now()
    FROM (
        SELECT
            coalesce(pg_catalog.round(avg(review.rating)::numeric, 2), 0)::numeric(3,2) AS rating_avg,
            count(*)::integer AS rating_count
        FROM public.store_reviews AS review
        WHERE review.store_id = target_store_id
    ) AS aggregate
    WHERE store.id = target_store_id;
END;
$$;

REVOKE ALL ON FUNCTION public.recompute_store_rating(uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.handle_store_review_rating()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        PERFORM public.recompute_store_rating(OLD.store_id);
        RETURN OLD;
    ELSIF TG_OP = 'UPDATE' THEN
        PERFORM public.recompute_store_rating(OLD.store_id);
        IF NEW.store_id IS DISTINCT FROM OLD.store_id THEN
            PERFORM public.recompute_store_rating(NEW.store_id);
        END IF;
        RETURN NEW;
    ELSE
        PERFORM public.recompute_store_rating(NEW.store_id);
        RETURN NEW;
    END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_store_review_rating() FROM PUBLIC;

DROP TRIGGER IF EXISTS store_reviews_recompute_rating ON public.store_reviews;
CREATE TRIGGER store_reviews_recompute_rating
AFTER INSERT OR UPDATE OR DELETE ON public.store_reviews
FOR EACH ROW EXECUTE FUNCTION public.handle_store_review_rating();

-- Orders, snapshots, vouchers, and private payment audit logs -----------------

CREATE TABLE IF NOT EXISTS public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text NOT NULL UNIQUE CHECK (char_length(btrim(code)) > 0),
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
    status text NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'paid', 'failed', 'cancelled', 'expired', 'refunded')),
    subtotal numeric(14,2) NOT NULL CHECK (subtotal >= 0),
    discount_total numeric(14,2) NOT NULL DEFAULT 0 CHECK (discount_total >= 0),
    total numeric(14,2) NOT NULL CHECK (total >= 0),
    currency char(3) NOT NULL DEFAULT 'IDR' CHECK (currency = 'IDR'),
    payment_provider text NOT NULL DEFAULT 'midtrans' CHECK (payment_provider = 'midtrans'),
    payment_reference text,
    payment_method text,
    paid_at timestamptz,
    expires_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT orders_total_consistent CHECK (total = subtotal - discount_total),
    CONSTRAINT orders_paid_timestamp CHECK (status <> 'paid' OR paid_at IS NOT NULL),
    CONSTRAINT orders_id_store_unique UNIQUE (id, store_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS orders_payment_reference_unique
    ON public.orders (payment_reference)
    WHERE payment_reference IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.order_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
    product_name text NOT NULL,
    category smallint NOT NULL CHECK (category BETWEEN 1 AND 10),
    selected_size text,
    selected_color text,
    quantity integer NOT NULL CHECK (quantity > 0),
    unit_price numeric(14,2) NOT NULL CHECK (unit_price > 0),
    discount_percent numeric(5,2) NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 100),
    line_total numeric(14,2) NOT NULL CHECK (line_total >= 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.order_vouchers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id uuid NOT NULL UNIQUE,
    store_id uuid NOT NULL,
    code text NOT NULL UNIQUE CHECK (char_length(btrim(code)) >= 8),
    signature text NOT NULL CHECK (char_length(signature) >= 32),
    status text NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'redeemed', 'expired', 'cancelled')),
    issued_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz,
    redeemed_at timestamptz,
    redeemed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT order_vouchers_order_store_fk
        FOREIGN KEY (order_id, store_id) REFERENCES public.orders(id, store_id) ON DELETE CASCADE,
    CONSTRAINT order_vouchers_redemption_consistent CHECK (
        (status = 'redeemed' AND redeemed_at IS NOT NULL AND redeemed_by IS NOT NULL)
        OR (status <> 'redeemed' AND redeemed_at IS NULL AND redeemed_by IS NULL)
    )
);

CREATE TABLE IF NOT EXISTS public.payment_webhook_logs (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
    provider text NOT NULL DEFAULT 'midtrans' CHECK (provider = 'midtrans'),
    notification jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(notification) = 'object'),
    signature_valid boolean NOT NULL DEFAULT false,
    processing_status text NOT NULL DEFAULT 'received'
        CHECK (processing_status IN ('received', 'processed', 'failed', 'ignored')),
    error_message text,
    received_at timestamptz NOT NULL DEFAULT now()
);

-- General and spatial indexes -------------------------------------------------

CREATE INDEX IF NOT EXISTS stores_owner_id_idx ON public.stores (owner_id);
CREATE INDEX IF NOT EXISTS stores_active_idx ON public.stores (is_active) WHERE is_active;
CREATE INDEX IF NOT EXISTS stores_location_gist_idx ON public.stores USING gist (location);
CREATE INDEX IF NOT EXISTS stores_rating_idx ON public.stores (rating_avg DESC, rating_count DESC);

CREATE INDEX IF NOT EXISTS store_reviews_store_created_idx
    ON public.store_reviews (store_id, created_at DESC);
CREATE INDEX IF NOT EXISTS store_reviews_user_idx ON public.store_reviews (user_id);

CREATE INDEX IF NOT EXISTS products_store_active_idx
    ON public.products (store_id, is_active);
CREATE INDEX IF NOT EXISTS products_category_idx ON public.products (category);
CREATE INDEX IF NOT EXISTS products_price_idx ON public.products (price);
CREATE INDEX IF NOT EXISTS products_created_idx ON public.products (created_at DESC);

CREATE INDEX IF NOT EXISTS orders_user_created_idx ON public.orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_store_created_idx ON public.orders (store_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_idx ON public.orders (status);
CREATE INDEX IF NOT EXISTS order_items_order_idx ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS order_items_product_idx ON public.order_items (product_id);
CREATE INDEX IF NOT EXISTS order_vouchers_store_status_idx ON public.order_vouchers (store_id, status);
CREATE INDEX IF NOT EXISTS payment_webhook_logs_order_idx ON public.payment_webhook_logs (order_id);
CREATE INDEX IF NOT EXISTS payment_webhook_logs_received_idx ON public.payment_webhook_logs (received_at DESC);
CREATE INDEX IF NOT EXISTS payment_webhook_logs_status_idx ON public.payment_webhook_logs (processing_status);

-- updated_at triggers ---------------------------------------------------------

DROP TRIGGER IF EXISTS users_set_updated_at ON public.users;
CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON public.users
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS profiles_set_updated_at ON public.profiles;
CREATE TRIGGER profiles_set_updated_at BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS stores_set_updated_at ON public.stores;
CREATE TRIGGER stores_set_updated_at BEFORE UPDATE ON public.stores
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS store_reviews_set_updated_at ON public.store_reviews;
CREATE TRIGGER store_reviews_set_updated_at BEFORE UPDATE ON public.store_reviews
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS products_set_updated_at ON public.products;
CREATE TRIGGER products_set_updated_at BEFORE UPDATE ON public.products
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS orders_set_updated_at ON public.orders;
CREATE TRIGGER orders_set_updated_at BEFORE UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS order_items_set_updated_at ON public.order_items;
CREATE TRIGGER order_items_set_updated_at BEFORE UPDATE ON public.order_items
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS order_vouchers_set_updated_at ON public.order_vouchers;
CREATE TRIGGER order_vouchers_set_updated_at BEFORE UPDATE ON public.order_vouchers
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Security-definer predicates keep owner checks out of recursive RLS lookups.
CREATE OR REPLACE FUNCTION public.is_store_owner(target_store_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.stores AS store
        WHERE store.id = target_store_id
          AND store.owner_id = auth.uid()
    );
$$;

CREATE OR REPLACE FUNCTION public.can_access_order(target_order_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.orders AS customer_order
        WHERE customer_order.id = target_order_id
          AND (
              customer_order.user_id = auth.uid()
              OR public.is_store_owner(customer_order.store_id)
          )
    );
$$;

REVOKE ALL ON FUNCTION public.is_store_owner(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_access_order(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_store_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_access_order(uuid) TO authenticated;

-- RLS -------------------------------------------------------------------------

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS users_select_own ON public.users;
CREATE POLICY users_select_own ON public.users
FOR SELECT TO authenticated USING (id = auth.uid());

DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles
FOR SELECT TO authenticated USING (id = auth.uid());

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
FOR UPDATE TO authenticated
USING (id = auth.uid())
WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS stores_public_read ON public.stores;
CREATE POLICY stores_public_read ON public.stores
FOR SELECT TO anon, authenticated USING (is_active);

DROP POLICY IF EXISTS stores_owner_read ON public.stores;
CREATE POLICY stores_owner_read ON public.stores
FOR SELECT TO authenticated USING (owner_id = auth.uid());

DROP POLICY IF EXISTS stores_owner_insert ON public.stores;
CREATE POLICY stores_owner_insert ON public.stores
FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS stores_owner_update ON public.stores;
CREATE POLICY stores_owner_update ON public.stores
FOR UPDATE TO authenticated
USING (owner_id = auth.uid())
WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS stores_owner_delete ON public.stores;
CREATE POLICY stores_owner_delete ON public.stores
FOR DELETE TO authenticated USING (owner_id = auth.uid());

DROP POLICY IF EXISTS products_public_read ON public.products;
CREATE POLICY products_public_read ON public.products
FOR SELECT TO anon, authenticated
USING (
    is_active
    AND EXISTS (
        SELECT 1 FROM public.stores AS store
        WHERE store.id = products.store_id AND store.is_active
    )
);

DROP POLICY IF EXISTS products_owner_read ON public.products;
CREATE POLICY products_owner_read ON public.products
FOR SELECT TO authenticated USING (public.is_store_owner(store_id));

DROP POLICY IF EXISTS products_owner_insert ON public.products;
CREATE POLICY products_owner_insert ON public.products
FOR INSERT TO authenticated WITH CHECK (public.is_store_owner(store_id));

DROP POLICY IF EXISTS products_owner_update ON public.products;
CREATE POLICY products_owner_update ON public.products
FOR UPDATE TO authenticated
USING (public.is_store_owner(store_id))
WITH CHECK (public.is_store_owner(store_id));

DROP POLICY IF EXISTS products_owner_delete ON public.products;
CREATE POLICY products_owner_delete ON public.products
FOR DELETE TO authenticated USING (public.is_store_owner(store_id));

DROP POLICY IF EXISTS store_reviews_authenticated_read ON public.store_reviews;
CREATE POLICY store_reviews_authenticated_read ON public.store_reviews
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.stores AS store
        WHERE store.id = store_reviews.store_id
          AND (store.is_active OR store.owner_id = auth.uid())
    )
);

DROP POLICY IF EXISTS store_reviews_user_insert ON public.store_reviews;
CREATE POLICY store_reviews_user_insert ON public.store_reviews
FOR INSERT TO authenticated
WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
        SELECT 1 FROM public.stores AS store
        WHERE store.id = store_reviews.store_id AND store.is_active
    )
);

DROP POLICY IF EXISTS store_reviews_user_update ON public.store_reviews;
CREATE POLICY store_reviews_user_update ON public.store_reviews
FOR UPDATE TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS store_reviews_user_delete ON public.store_reviews;
CREATE POLICY store_reviews_user_delete ON public.store_reviews
FOR DELETE TO authenticated USING (user_id = auth.uid());

-- Orders are written only by the trusted backend/service role.
DROP POLICY IF EXISTS orders_buyer_or_owner_read ON public.orders;
CREATE POLICY orders_buyer_or_owner_read ON public.orders
FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.is_store_owner(store_id));

DROP POLICY IF EXISTS order_items_buyer_or_owner_read ON public.order_items;
CREATE POLICY order_items_buyer_or_owner_read ON public.order_items
FOR SELECT TO authenticated USING (public.can_access_order(order_id));

DROP POLICY IF EXISTS order_vouchers_buyer_read ON public.order_vouchers;
CREATE POLICY order_vouchers_buyer_read ON public.order_vouchers
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.orders AS customer_order
        WHERE customer_order.id = order_vouchers.order_id
          AND customer_order.user_id = auth.uid()
    )
);

DROP POLICY IF EXISTS order_vouchers_owner_read ON public.order_vouchers;
CREATE POLICY order_vouchers_owner_read ON public.order_vouchers
FOR SELECT TO authenticated USING (public.is_store_owner(store_id));

-- A store owner can redeem an active voucher once, but cannot resurrect it.
DROP POLICY IF EXISTS order_vouchers_owner_redeem ON public.order_vouchers;
CREATE POLICY order_vouchers_owner_redeem ON public.order_vouchers
FOR UPDATE TO authenticated
USING (public.is_store_owner(store_id) AND status = 'active')
WITH CHECK (
    public.is_store_owner(store_id)
    AND status = 'redeemed'
    AND redeemed_by = auth.uid()
    AND redeemed_at IS NOT NULL
);

-- Column privileges prevent owners from rewriting voucher identity/signature.
REVOKE UPDATE ON TABLE public.order_vouchers FROM authenticated;
GRANT UPDATE (status, redeemed_at, redeemed_by)
    ON public.order_vouchers TO authenticated;

-- No client policy exists for payment_webhook_logs; service_role bypasses RLS.
REVOKE ALL ON TABLE public.payment_webhook_logs FROM anon, authenticated;

COMMIT;
