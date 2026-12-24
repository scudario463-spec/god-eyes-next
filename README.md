# GOD EYES Next

A local browser control center and a separately hosted Safari camera companion. The PC runs COCO-SSD with TensorFlow.js WebGL. Detection includes the person class and common COCO objects. No simulated video is provided.

## PC
Install Node.js 22.12 or newer. Run `npm ci`, then `npm run dev`. Open the localhost URL printed by Vite. The development server binds to loopback.

## Phone deployment
Build with `npm run build`. Host the contents of dist on an HTTPS static host. For GitHub Pages, create a repository containing this project, push to main, open Settings > Pages > Build and deployment > Source and select GitHub Actions. Run Actions > Deploy phone companion > Run workflow if needed. The workflow publishes dist. Use the resulting Pages URL ending in /phone.html in the PC dashboard.

## Pair
Put both devices on the same Wi-Fi. Enter the hosted phone.html URL on the PC and select Create pairing offer. Scan the QR with the iPhone camera, then open the link in Safari. Select front or rear and tap Start camera and pair. Grant camera permission. Copy the answer and transfer it to the PC using a method of your choice, paste it into Phone answer and select Connect answer. Select Start detection once video appears. Pairing data contains session connection details, so share it only with the intended device. The URL fragment is handled in the browser. A restrictive or isolated Wi-Fi network may prevent a direct connection.

The first detection load downloads the model from its default public model host. Browser WebGL determines GPU acceleration. No paid API is required. The companion requires an HTTPS secure context. Physical iPhone pairing and live inference require device testing.

## Scope
This first milestone provides video, object/person detection and inference timing. Hand/pose tracking, environmental analysis, enhancement and voice commands are future work.
