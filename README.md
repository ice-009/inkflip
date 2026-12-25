# Inkflip

[Open Inkflip](https://inkflip-gamma.vercel.app)

Make a dark reading copy of a PDF for iPad or desktop. All conversion happens in the browser. Files, fonts and the PDF worker use local browser resources. No document upload, analytics or API key is required.

## Reading on iPad

Choose a PDF from Files. Check the preview and switch pages with the page controls. Select **Draw rectangle** and drag around any figure that needs its original background and colors. Repeat for other figures. Choose **Convert PDF**, then **Download PDF** and use the share sheet to save to Files or Books.

## How colors work

- **Keep images & colors** inverts neutral shades (RGB channel spread below 14). Dark colors are blended toward white until their weighted RGB brightness reaches 130. Brighter colors are unchanged. The converter records bitmap drawing bounds in the page canvas and skips those rectangles unless a single bitmap covers over 85% of the page.
- **Convert scans, keep colors** also processes small and tiled images. Use this when a scan remains white.
- **Invert all colors** gives a photographic negative.
- Manual rectangles override every mode. They preserve the rendered area before JPEG compression. Vector diagrams, transparency, rotated or overlapping images, full-page photos and scans can confuse automatic detection. Inspect important figures and their labels.

## Tradeoffs

PDF.js renders one page at a time at up to 180 dpi, capped at 3000 pixels on the long edge. pdf-lib assembles JPEG pages at 95% quality. The output preserves visual layouts but loses searchable text, accessibility structure, live links, forms and signatures. Keep the original. Very long documents can exhaust browser memory. Unlock password-protected PDFs before use.

## Development

Use Node 22 or newer and Python 3. Run `npm ci` and `npm start`, then visit http://localhost:8080. To self-host, run `npm run build` and serve the contents of `dist/` with JavaScript MIME types for .mjs.

Run `npx playwright install chromium webkit`, then `npm test` and `WEBKIT=1 npm test`. The test generates a two-page PDF, protects a rectangle, downloads the conversion, reopens it and samples its pixels.

## License

MIT for Inkflip. The build copies the licenses for PDF.js, pdf-lib, DM Sans, Instrument Serif and Lucide alongside their assets.
