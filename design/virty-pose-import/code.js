// Pasang potongan sheet pada master Virty agar instance desktop dan mobile ikut berubah.
async function installPoses() {
  const page = await figma.getNodeByIdAsync("0:1");
  if (page?.type !== "PAGE") throw Error("Buka file desain Virtualy.");
  await figma.setCurrentPageAsync(page);
  const sheet = await figma.getNodeByIdAsync("73:66");
  const family = await figma.getNodeByIdAsync("71:127");
  const image = sheet?.fills?.find(paint => paint.type === "IMAGE");
  if (!image || family?.type !== "COMPONENT_SET") throw Error("Sheet atau komponen Virty tidak ditemukan.");

  const ids = ["71:2", "71:3", "71:34", "71:65", "71:96"];
  const components = await Promise.all(ids.map(id => figma.getNodeByIdAsync(id)));
  if (components.some(node => node?.type !== "COMPONENT")) throw Error("Master pose tidak lengkap.");
  const listening = family.children.find(node => node.name === "Pose=Mendengarkan") || figma.createComponent();
  family.appendChild(listening);
  listening.name = "Pose=Mendengarkan";
  listening.resize(224, 240);
  listening.x = 1000;
  listening.y = 0;
  listening.fills = [];
  family.resize(1224, 240);
  components.push(listening);

  const names = ["Kepala", "Siap", "Ancang-ancang", "Lambai", "Turunkan sayap", "Mendengarkan"];
  for (const [index, component] of components.entries()) {
    const layerName = "Character sheet · " + names[index];
    const tile = component.children.find(node => node.name === layerName) || figma.createRectangle();
    component.appendChild(tile);
    tile.name = layerName;
    tile.resize(component.width, component.width);
    tile.x = 0;
    tile.y = (component.height - component.width) / 2;
    tile.cornerRadius = index === 0 ? component.width / 2 : 0;
    tile.fills = [{
      type: "IMAGE",
      imageHash: image.imageHash,
      scaleMode: "CROP",
      imageTransform: [[1 / 3, 0, (index % 3) / 3], [0, 0.5, Math.floor(index / 3) / 2]]
    }];
    for (const child of component.children) child.visible = child.id === tile.id;
    if (index > 0) component.name = "Pose=" + names[index];
  }

  const sequence = components.slice(1, 5);
  for (const [index, source] of sequence.entries()) {
    const target = sequence[(index + 1) % sequence.length];
    await source.setReactionsAsync([{
      trigger: index === 0 ? {type: "ON_CLICK"} : {type: "AFTER_TIMEOUT", timeout: [0, 0.12, 0.28, 0.18][index]},
      actions: [{
        type: "NODE", destinationId: target.id, navigation: "CHANGE_TO",
        transition: {type: "DISSOLVE", duration: 0.12, easing: {type: "EASE_OUT"}},
        preserveScrollPosition: false
      }]
    }]);
  }
}

installPoses().then(() => figma.closePlugin("Enam pose Virty sudah terpasang."))
  .catch(error => figma.closePlugin(error.message));
