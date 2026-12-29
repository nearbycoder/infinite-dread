# Sculpting models

Every model is a function in `forge/` that presses lumps of clay together. The forge fires the clay into a mesh, simplifies it, paints it and bakes contact shadow into the colour. It does this for three levels of detail.

```
tools/clay.sh heroes vane quill                      # build only these, into .work/m/
node tools/look.mjs .work/a.jpg heroes 0 vane quill  # photograph them in the game's own renderer
node tools/look.mjs .work/b.jpg heroes 2 vane quill  # the same at the lowest level of detail
tools/forge.sh                                       # rebuild every pack into web/assets/
PACKS=heroes tools/forge.sh                          # rebuild one
```

`look.mjs` reads settings from the environment: `C` columns, `W` `H` picture size, `S` cell size in metres (small means closer), `YAW`, `UP` camera height, `PH` walk phase. A big single portrait is `C=1 W=900 H=900 node tools/look.mjs ...`.

## The rules

- Metres. The model stands on Y = 0 and faces +Z.
- Order in `forge/main.blood` is fixed. The simulation finds models by index.
- `k.on(TAG, pivot)` says which limb the next shapes belong to and what it turns about. `LEG_L/R` bend at 0.52 of the pivot's height. `ARM_L/R`, `HEAD`, `JAW`, `WING_L/R`, `TAIL`, `CAPE`, `LEAF`, `SPINE`, `BUG_A/B`, `SPIN`, `ORBIT` and `FLOAT` each move in `animate` in `web/shaders/mesh.wgsl`. End with `k.still()`.
- `k.keep = [fine, middle, low]` is the triangle budget. The horde puts thousands of creatures on screen at the middle and low levels, so those two matter most. The middle level is fired again on a coarser grid with thin parts thickened. The low level is not simplified at all: each lump becomes one plain solid, the largest first, until the budget is spent (`forge/blocks.blood`). A few big lumps therefore read better from afar than many small ones.
- `k.res` is how many cells the clay is fired at along its longest side. Raise it for small details, up to about 260.

## Clay

`k.ink(0xRRGGBB, MATERIAL)` sets colour and surface. `k.lit(color, glow)` makes it shine. Materials are `CLOTH STEEL SKIN BONE STONE WOOD FOLIAGE ICE HIDE CHITIN MASONRY GOLD SLIME LEATHER ROOF GLASS`. Each has its own bump map, roughness and light response, so pick the true one.

| Shape | Use |
|---|---|
| `egg(c, rx, ry, rz, ax, ay, az)` | muscles, heads, plates |
| `limb(a, b, r0, r1)`, `chain(points, r0, r1)` | arms, branches, horns, roots |
| `ring(c, axis, major, minor, flat)` | bands, trim, ribs |
| `block(c, w, h, d, rx, ry, rz)` | planks, masonry, buckles |
| `barrel(c, h, r0, r1, flat)`, `skirt(c, h, hem, top, flat, fold, folds)` | towers, belts, robes |
| `rock(c, rx, ry, rz, rough)` | stone |

`k.blend(r)` is how softly a shape melts into what is already there: 0 for a hard seam, a third of the radius for flesh. `k.carve()` cuts until `k.fill()`. `k.rough(swell, pitch)` adds unevenness.

Thin or sharp things skip the clay: `blade`, `sheet` (cloth from a function), `fin`, `turned`, `hoop`, `gemstone`. Clay thinner than about one cell disappears, so use these for anything fine.

`anatomy.blood` holds bodies: `legs`, `arms`, `torso`, `face`, `skull`, `skeleton`, `wings`, `beast`, `muzzle`, `horns`, `pauldron`, `sword`.

## Giants

`masonry.blood` builds the small, human-sized things that make a huge thing look huge, as plain triangles. Everything stands on a `Site`, so a street can hang off a spider: `bastion`, `house`, `window`, `hull`, `folk`, `ladder`, `links`, `lamp`, `hanging`, `hawser`, `snag`.

Sculpt a giant at about three metres and finish with `k.grow(s)`. It moves at the size it was sculpted, so limbs bend where they should. `s` is remembered in halves, up to 31.

Add a weather code to a material, as in `k.ink(0x33291f, STONE + ASH)`, and whatever faces the sky gathers `SNOW`, `MOSSY`, `SAND`, `ASH` and so on.

A colossus also needs its size in `COLOSSUS_SPAN` in `sim/engine/draw.blood`, or it vanishes while part of it is still on screen.

## What good looks like

1. The silhouette names the model at thirty metres.
2. Three sizes of shape: one big mass, a few medium, small detail gathered where the eye should go.
3. Two or three main colours, one accent, and at most one glow.
4. Surfaces differ. Steel beside cloth beside skin reads as real.
5. The lowest level of detail still looks like the same thing.

Look at every model from the front, back and side, up close and at game distance, before calling it done.
