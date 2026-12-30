# T-shirt in 3D

A page of Mockup Maker: put pictures on a T-shirt, turn it round, and save a PNG or a short clip. Everything stays in the browser.

| File | What it does |
| --- | --- |
| `index.html`, `shirt.css` | The page. It uses `../studio.css`, `../theme.js`, `../colour.js` and `../panels.js` |
| `shirt.js` | Pictures, dragging, keyboard, saving |
| `cloth.js` | The shirt in WebGL: light, cotton and printing |
| `place.js` | The placement maths, tested in `test/shirt.test.js` |
| `shirt.glb` | The light model, made by `make-model.py` |
| `three/` | [Three.js](https://threejs.org) 0.178, MIT licence. One import path in `GLTFLoader.js` was changed so all files sit in one folder |

## Update the shirt

When the Blender shirt changes, run this from the project folder. It opens the `.blend`, never saves it, and replaces `shirt.glb`.

```powershell
D:/programs/blender/blender.exe --background --factory-startup --threads 6 --python studio/shirt/make-model.py
```

It finds `blender-mockups/assets/tee/tshirt.blend` beside the project, or takes `-- --source FILE`. Add `--draft` for a quick, rough look, or `--hanger` to keep the hanger. The script stops with a message if a panel, the label or the pattern map is missing. Then run `npm test`, which checks the size of the model and that prints lie on it at true size and unmirrored.

## How printing works

Every panel of the shirt has a flat sewing pattern. The script gives each point of the light model its place on that flat cloth, in metres, and joins the front, back and sleeves along their seams. The page works out, for every pixel, where on the cloth it is and which part of each picture lies there. Pictures therefore follow the folds and run round the side seams, and stay sharp when you zoom in.
