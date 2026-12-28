# Mockup Maker

**[Open the Mockup Maker](https://robxc.github.io/mockup-maker/)**

![A laptop, phone, framed posters, street poster, book, business cards, mug and shop sign made with the Mockup Maker](studio/preview.webp)

A free tool for showing your designs in realistic photos. Add your images, choose a scene and a colour grade, set the light, and download a PNG or JPG.

The scenes were modelled and lit in Blender. Each one was rendered twice, with a white surface where the artwork goes and with a black one. Light adds up, so `black + artwork × (white − black)` is the picture that render would have given with your artwork in it, including its real shadows, folds and reflections. A WebGL shader does that sum in the browser, then adds the glow, contrast, colour grade and grain. Your images are never uploaded.

Surface scans and room light come from [Poly Haven](https://polyhaven.com) (CC0).

## Poster Wall

A web component that hangs your images as framed posters under a moving lamp. No libraries, no build step.

**[See the Poster Wall](https://robxc.github.io/mockup-maker/wall.html)**

![Seven framed posters on a dark wall, lit by a lamp](demo/preview.webp)

### Use it

Copy the two files in `src/` into your project, then put images inside the tag:

```html
<script type="module" src="poster-wall.js"></script>

<poster-wall wall="ink" frame="oak">
  <h2 slot="title">Recent posters</h2>
  <img src="lake.webp" width="800" height="1200" alt="Lake at sunset">
  <img src="rain.webp" width="1500" height="1000" alt="Umbrella in the rain">
</poster-wall>
```

Set `width` and `height` on each image so the wall is the right shape before the images load.

| Option | Where | Values |
| --- | --- | --- |
| `wall` | `<poster-wall>` | `plaster` (default), `ink`, `clay` |
| `frame` | `<poster-wall>` | `black` (default), `oak`, `white` |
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

You need Node.js 21 or newer. There is nothing to install.

```sh
npm start
npm test
```

## Credits

Designed and built by [Robert](https://robert-showcase.vercel.app). The sample posters are original and drawn in code in [`demo/posters/source.html`](demo/posters/source.html), and the sample screens in [`studio/samples/source.html`](studio/samples/source.html). The demo uses the [Archivo](https://fonts.google.com/specimen/Archivo) typeface under the [Open Font License](demo/fonts/OFL.txt).

[MIT licence](LICENSE).
