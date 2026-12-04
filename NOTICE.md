# Third-party notices

## FAW (foundry-auto-wall)

Source: https://github.com/DimitroffVodka/foundry-auto-wall

Files of this module that adapt FAW code:

- `src/detect/morphology.js` (adapts `scripts/detect-core.js`: `erode`, `dilate`, `removeSmallComponents`,
  `applyEdgeMargin`)
- `src/detect/trace.js` (adapts `scripts/detect-core.js`: the collapse of junction blobs to one node in `traceSkeleton`)

The FAW license text follows.

MIT License

Copyright (c) 2025 ThreeHats (original Auto-Wall)
Copyright (c) 2026 DimitroffVodka (Foundry VTT module)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
