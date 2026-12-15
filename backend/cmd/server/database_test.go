package main

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestPingWithRetrySucceedsAfterSlowFirstAttempt(t *testing.T) {
	calls := 0
	ping := func(context.Context) error {
		calls++
		if calls < 3 {
			return context.DeadlineExceeded
		}
		return nil
	}
	if err := pingWithRetry(context.Background(), ping, 4, time.Millisecond); err != nil {
		t.Fatalf("pingWithRetry = %v, want nil", err)
	}
	if calls != 3 {
		t.Fatalf("calls = %d, want 3", calls)
	}
}

func TestPingWithRetryReturnsLastErrorWhenAllAttemptsFail(t *testing.T) {
	calls := 0
	want := errors.New("database down")
	ping := func(context.Context) error {
		calls++
		return want
	}
	if err := pingWithRetry(context.Background(), ping, 3, time.Millisecond); !errors.Is(err, want) {
		t.Fatalf("pingWithRetry = %v, want %v", err, want)
	}
	if calls != 3 {
		t.Fatalf("calls = %d, want 3", calls)
	}
}

func TestPingWithRetryStopsWhenContextCancelled(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	calls := 0
	ping := func(context.Context) error {
		calls++
		cancel()
		return context.DeadlineExceeded
	}
	if err := pingWithRetry(ctx, ping, 4, time.Hour); !errors.Is(err, context.Canceled) {
		t.Fatalf("pingWithRetry = %v, want context.Canceled", err)
	}
	if calls != 1 {
		t.Fatalf("calls = %d, want 1", calls)
	}
}
