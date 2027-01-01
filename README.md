# Mockup Maker

**[Open the Mockup Maker](https://robxc.github.io/mockup-maker/)**

[![Tests](https://github.com/Robxc/mockup-maker/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/Robxc/mockup-maker/actions/workflows/tests.yml)

![Mockups on laptops, phones, a tablet, vintage screens, a billboard, a banner, posters, a book, cards, a mug and a shop sign](studio/preview.webp)

A free tool for showing your designs in realistic photos. It runs in the browser, needs no account, and never uploads your images.

## What is a mockup?

A mockup is a picture of your design in real life: your website on a laptop, your poster on a wall, or your logo on a mug. It shows what the finished thing could look like before anything is printed, built or bought.

## Why use one?

A flat image shows what you made. A mockup also shows what it is for.

- **People understand it faster.** A client may struggle to picture a logo file as a shop sign. A photo of the sign shows them.
- **You can spot problems early.** Text that is too small or colours that are too weak are easier to notice on a phone or a wall than in a design program.
- **Your work looks finished.** Portfolios, proposals and social posts look more complete with a photo than with a bare screenshot.
- **It saves time and money.** You don't need to print a sample, borrow a laptop or set up a photo shoot.

It is useful for designers, developers, students, small businesses and anyone else with something to show.

**Example:** you designed a logo for a café. Instead of sending only the logo, send it on a mug, a business card and a shop sign. The owner can see their café, not just a drawing.

Want to present a whole website or app, with its description and links? Use [Live Cover](https://robxc.github.io/live-cover/).

## Make a mockup

1. Choose a mockup from the gallery. Search for it, or filter by screens, signs and posters, clothing, or print and gifts.
2. Add your images as JPG, PNG, WebP or SVG.
3. Pick a colour grade, then set the brightness and warmth. On T-shirts you can also make the folds softer or deeper.
4. Choose a size and download a PNG or JPG.

### Image sizes

These sizes match each scene and give the sharpest result.

| Scene | Best size |
| --- | --- |
| Laptop and dark laptop | 1920 × 1200 px |
| Monitor | 2560 × 1440 px |
| Tablet | 2030 × 1400 px |
| Phone | 1080 × 2340 px |
| Android phone | 1080 × 2364 px |
| 1980s computer and 1970s TV | 1600 × 1200 px |
| Billboard | 2800 × 1400 px |
| Street screen | 1080 × 1920 px |
| Roll-up banner | 1200 × 2600 px |
| Framed posters | Left and right 1400 × 2100 px, middle 2100 × 1400 px |
| Street poster | 1400 × 2100 px |
| Book cover | 1400 × 2100 px |
| T-shirts | 2400 × 3200 px each, with a transparent background |
| Business cards | 2100 × 1200 px each |
| Mug | 2000 × 2000 px |
| Shop sign | 2000 × 2000 px |

Other shapes work too. **Fill the space** crops the edges, and **Show all of it** leaves white around the image. On a T-shirt, see-through parts of your design show the shirt instead of white.

### T-shirts

There are six T-shirt mockups. One is a real photo of a shirt on a hanger. Two show the front and the back side by side, one plain and one with a ribbed collar. Hang them on beech, walnut, white, black or wire hangers, or on none. All three can have any background. Three show the shirt worn by a mannequin: in a studio, in a shop, and from both sides. When a photo shows both sides and you add a single design, the back can stay plain or carry the same design.

**[T-shirt in 3D](https://robxc.github.io/mockup-maker/studio/shirt/)** lets you turn a shirt round, drag your designs onto the front, back, sides and sleeves, and save a picture or a short clip.

### Theme

The **Theme** menu switches between dark, light and matching your device, and sets the accent colour. Any colour works: the page picks readable text for it and adjusts outlines so they can be seen.

### Links

Every mockup has its own address, so you can bookmark or share one: [`studio/#mug`](https://robxc.github.io/mockup-maker/studio/#mug) opens the mug straight away.

### Panels

Drag the divider to resize the picture and the settings, or focus it and use the arrow keys. Double-click it to reset. Sections fold, and your layout is remembered on your device. On a phone or a small tablet the settings are tabs at the bottom instead: tap one to open it, and tap it again to give the whole screen to the picture.

### Choices

- **Colour grades:** Golden hour, Clean studio, Faded film, Moody, and Black and white.
- **Shirt colour:** white, black, grey, navy, forest green, red, sand or any colour you like.
- **Background:** behind the T-shirt on a hanger and the front and back pairs, choose from 18 walls, such as window light, a terrace, palm shade, stone, concrete, brick, green tiles, painted boards, wood slats and blue metal. Or pick a plain colour, or add your own photo. **Shadow**, under Light, sets how strongly the shirt shades it.
- **Wall colour:** on every indoor scene with a painted wall, and on the shop sign.
- **Download sizes:** landscape 2400 × 1600, square 2000 × 2000, portrait 1600 × 2000 and story 1080 × 1920.

## More scenes and custom images

Nearly every scene is modelled, lit and rendered in Blender, and more are coming. Want your own product or scene? You can [ask for a custom Blender image](https://robert-showcase.vercel.app/#contact), for a fee.

## How the photos work

The scenes were modelled and lit in Blender, apart from the T-shirt on a hanger, which is a real photo, and the front and back pairs, which were cut out of pictures and hung on Blender hangers. All are separated into the same layers. Each render was rendered twice: once with a white surface where the artwork goes, and once with a black one. Light adds up, so

```
picture = black + artwork × (white − black)
```

is the picture that render would have given with your artwork in it, including its real shadows, folds and reflections. On a T-shirt the whole shirt is that surface, so its colour can change along with the print. A WebGL shader does that sum in the browser, then adds the glow, contrast, colour grade and grain.

The page shows a light preview of each scene and only fetches the full-size renders for a download.

| File | What it does |
| --- | --- |
| [`studio/scenes.js`](studio/scenes.js) | The list of scenes, their image sizes, and loading |
| [`studio/gallery.js`](studio/gallery.js) | The gallery people start in, with its search and filters |
| [`studio/pack-scenes.js`](studio/pack-scenes.js) | Makes the files of a new scene small. Run it with Node after adding one |
| [`studio/looks.js`](studio/looks.js) | The colour grades |
| [`studio/photo.js`](studio/photo.js) | Puts the artwork into the photo and grades it |
| [`studio/theme.js`](studio/theme.js) | Dark and light looks, and the accent colour |
| [`studio/colour.js`](studio/colour.js) | The colour picker |
| [`studio/panels.js`](studio/panels.js) | Resizable and foldable panels |
| [`studio/mesh.js`](studio/mesh.js) | Follows curved and creased surfaces |
| [`studio/shirt/`](studio/shirt/) | The T-shirt in 3D |

## Mockup Gallery

A web component that hangs your images as framed posters under a moving lamp. No libraries, no build step.

**[See the Mockup Gallery](https://robxc.github.io/mockup-maker/gallery.html)**

![Seven framed posters on a dark wall, lit by a lamp](demo/preview.webp)

### Use it

Copy the files in `src/` into your project, including its licence, then put images inside the tag:

```html
<script type="module" src="mockup-gallery.js"></script>

<mockup-gallery wall="ink" frame="oak">
  <h2 slot="title">Recent posters</h2>
  <img src="lake.webp" width="800" height="1200" alt="Lake at sunset">
  <img src="rain.webp" width="1500" height="1000" alt="Umbrella in the rain">
</mockup-gallery>
```

Set `width` and `height` on each image so the wall is the right shape before the images load.

| Option | Where | Values |
| --- | --- | --- |
| `wall` | `<mockup-gallery>` | `plaster` (default), `ink`, `clay` |
| `frame` | `<mockup-gallery>` | `black` (default), `oak`, `white` |
| `data-weight` | `<img>` | How much area it gets. `2` is twice the area of the others |
| `data-full` | `<img>` | A larger image to show when the poster is opened |
| `slot="title"` | any element | A heading painted on the wall |

For your own colours, set `--wall`, `--wall-text`, `--mat`, `--frame-light` and `--frame-dark` in CSS.

Call `wall.show(2)` to open the third poster. The wall fires `poster-open` with `{ index, image }` whenever one is opened, and re-hangs itself when you add or remove images.

### How it works

**Hanging.** Giving every poster the same height makes wide ones overpower tall ones. Here every poster gets the same *area*, and each row shares a centre line, as in a gallery. Row breaks are chosen by comparing every possible split and keeping the most even one, so the last poster isn't left stranded.

**Light.** The lamp is a point in front of the wall. Each frame's shadow falls away from it, and gets longer as the frame gets further away. Posters dim with the cube of the light's angle, which is how light falls across a flat wall. Shadows and light only move with `transform` and `opacity`, so the browser never has to lay out the page again.

**For everyone.** Your images stay ordinary `<img>` elements in the page. Posters are buttons, so they work from a keyboard, and moving between them moves the lamp. The viewer supports the arrow keys and Escape. With reduced motion turned on, the lamp stays still.

The maths is in [`src/geometry.js`](src/geometry.js), separate from the page so it can be tested on its own.

## Run it yourself

Use Node.js 22 or 24 (both tested automatically). There is nothing to install.

```sh
git clone https://github.com/Robxc/mockup-maker.git
cd mockup-maker
npm start
```

Open [Mockup Maker](http://localhost:4300/) or the [Mockup Gallery](http://localhost:4300/gallery.html) in your browser. Keep the terminal running while you use the local pages, and press Ctrl+C to stop the server.

Run the automated tests in a separate terminal inside the project folder:

```sh
npm test
```

The [GitHub Actions test workflow](https://github.com/Robxc/mockup-maker/actions/workflows/tests.yml) also runs on pull requests and pushes to `main`, using Node.js 22 and 24.

## Credits

Designed and built by [Robert](https://robert-showcase.vercel.app). The sample posters are original and drawn in code in [`demo/posters/source.html`](demo/posters/source.html), and the sample screens in [`studio/samples/source.html`](studio/samples/source.html). The demo uses the [Archivo](https://fonts.google.com/specimen/Archivo) typeface under the [Open Font License](demo/fonts/OFL.txt).

The T-shirt in 3D is drawn with [three.js](https://threejs.org) under the [MIT licence](studio/shirt/three/LICENSE).

Surface scans and room light come from [Poly Haven](https://polyhaven.com) (CC0).

## Licence

Mockup Maker is free to use, also for paid work, under the [Mockup Maker Licence](LICENSE). In short:

- The pictures you make with it are yours. You can publish and sell them, with no credit needed.
- You can run a copy on your own computer and change it for yourself.
- You can't sell or share the tool, host a copy for others, or take the blank mockups out of it.

The [Mockup Gallery](#mockup-gallery) in `src/` has its own [MIT licence](src/LICENSE), so you can copy it into any project. Versions published before this licence was added stay under the MIT licence.

Want to do something else with it? [Ask me](https://robert-showcase.vercel.app/#contact).
