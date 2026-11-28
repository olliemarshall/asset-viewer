# Vector-assisted symbol search (experimental)

Drawings are rendered locally as before. A bounded PDF.js operator-list index records compact painted-path bounding boxes in the rendered canvas coordinate system. Long linework is ignored as a seed. A padded spatial grid restricts raster template matching to nearby ink; separate paths in a compound symbol can contribute to the same search neighbourhood. The final match is still a raster shape hypothesis, not an identification of a CAD entity.

In the symbol finder, vector-assisted search is enabled when compact paths are available. Disable it for a full raster comparison, especially for scanned, mixed, clipped, flattened or heavily batched drawings. If no useful vector anchors intersect the drawing region, search falls back to raster. The suggestions panel reports the actual mode and the number of anchors examined. A vector index cannot establish completeness: missing symbols and false positives remain possible.

Highlights use observed target ink near the matched template rather than only the reference shape. Accepted candidates still require engineer review and the existing explicit shared-draft save. No reference drawing or standards content is bundled; no new server processing, persistent vector index, database change or external service is introduced.

Tests use synthetic PDF operator lists and raster shapes. Real scheme-plan accuracy, PDF.js operator compatibility across complex PDFs and browser performance require further validation. This is a vector-assisted matching stage, not the planned full vector scene graph or automatic compound-symbol classification.
