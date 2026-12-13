/**
 * Pure JavaScript ISO/IEC 18004 QR Code Generator (Byte mode, EC Level M, Versions 1-4).
 * Zero external dependencies — produces real, smartphone-scannable SVG QR stickers for lab assets.
 */
(function (global) {
  "use strict";

  // GF(256) tables with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11D)
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) {
      GF_EXP[i] = GF_EXP[i - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeRemainder(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const rem = new Uint8Array(ecCount);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ rem[0];
      for (let j = 0; j < ecCount - 1; j++) {
        rem[j] = rem[j + 1];
      }
      rem[ecCount - 1] = 0;
      if (factor !== 0) {
        for (let j = 0; j < ecCount; j++) {
          rem[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return rem;
  }

  // Version specs for EC Level M (00)
  // { ver, size, dataBytes, ecPerBlock, blocks, align: [...] }
  const VERSIONS_M = [
    { ver: 1, size: 21, dataBytes: 16, ecPerBlock: 10, blocks: 1, align: [] },
    { ver: 2, size: 25, dataBytes: 28, ecPerBlock: 16, blocks: 1, align: [6, 18] },
    { ver: 3, size: 29, dataBytes: 44, ecPerBlock: 26, blocks: 1, align: [6, 22] },
    { ver: 4, size: 33, dataBytes: 64, ecPerBlock: 18, blocks: 2, align: [6, 26] },
    { ver: 5, size: 37, dataBytes: 86, ecPerBlock: 24, blocks: 2, align: [6, 30] },
  ];

  function encodeUTF8(str) {
    if (typeof TextEncoder !== "undefined") {
      return Array.from(new TextEncoder().encode(str));
    }
    const bytes = [];
    for (let i = 0; i < str.length; i++) {
      bytes.push(str.charCodeAt(i) & 0xff);
    }
    return bytes;
  }

  function buildCodewords(bytes, spec) {
    const bits = [];
    function pushBits(val, len) {
      for (let i = len - 1; i >= 0; i--) {
        bits.push((val >>> i) & 1);
      }
    }

    // Mode indicator: Byte (0100)
    pushBits(0b0100, 4);
    // Character count (8 bits for versions 1-9)
    pushBits(bytes.length, 8);
    for (const b of bytes) pushBits(b, 8);

    const capacityBits = spec.dataBytes * 8;
    const terminator = Math.min(4, capacityBits - bits.length);
    pushBits(0, terminator);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataCodewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      dataCodewords.push(byte);
    }

    const padBytes = [0xec, 0x11];
    let padIdx = 0;
    while (dataCodewords.length < spec.dataBytes) {
      dataCodewords.push(padBytes[padIdx % 2]);
      padIdx++;
    }

    // Split into blocks & compute Reed-Solomon EC
    const blockSize = Math.floor(spec.dataBytes / spec.blocks);
    const dataBlocks = [];
    const ecBlocks = [];
    for (let b = 0; b < spec.blocks; b++) {
      const slice = dataCodewords.slice(b * blockSize, (b + 1) * blockSize);
      dataBlocks.push(slice);
      ecBlocks.push(Array.from(rsComputeRemainder(slice, spec.ecPerBlock)));
    }

    // Interleave data codewords, then EC codewords
    const finalBytes = [];
    for (let i = 0; i < blockSize; i++) {
      for (let b = 0; b < spec.blocks; b++) finalBytes.push(dataBlocks[b][i]);
    }
    for (let i = 0; i < spec.ecPerBlock; i++) {
      for (let b = 0; b < spec.blocks; b++) finalBytes.push(ecBlocks[b][i]);
    }
    return finalBytes;
  }

  function formatBits(mask) {
    // EC Level M = 00
    const data = (0b00 << 3) | (mask & 7);
    let rem = data << 10;
    for (let i = 14; i >= 10; i--) {
      if ((rem >>> i) & 1) {
        rem ^= 0x537 << (i - 10);
      }
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function createMatrix(spec, codewords) {
    const n = spec.size;
    // 0 = light, 1 = dark; isFunc marks reserved function modules
    const mat = Array.from({ length: n }, () => new Int8Array(n));
    const isFunc = Array.from({ length: n }, () => new Uint8Array(n));

    function setMod(r, c, val, fn) {
      if (r < 0 || c < 0 || r >= n || c >= n) return;
      mat[r][c] = val ? 1 : 0;
      if (fn) isFunc[r][c] = 1;
    }

    function drawFinder(top, left) {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = top + dr;
          const c = left + dc;
          if (r < 0 || c < 0 || r >= n || c >= n) continue;
          const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const isCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          setMod(r, c, inOuter && (isBorder || isCenter), true);
        }
      }
    }

    drawFinder(0, 0);
    drawFinder(0, n - 7);
    drawFinder(n - 7, 0);

    // Alignment pattern(s)
    if (spec.align.length > 0) {
      for (const r of spec.align) {
        for (const c of spec.align) {
          if (isFunc[r][c]) continue;
          for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
              const dist = Math.max(Math.abs(dr), Math.abs(dc));
              setMod(r + dr, c + dc, dist === 2 || dist === 0, true);
            }
          }
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < n - 8; i++) {
      setMod(6, i, i % 2 === 0, true);
      setMod(i, 6, i % 2 === 0, true);
    }

    // Reserve format info areas & dark module
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        isFunc[8][i] = 1;
        isFunc[i][8] = 1;
      }
    }
    for (let i = n - 8; i < n; i++) {
      isFunc[8][i] = 1;
      isFunc[i][8] = 1;
    }
    setMod(4 * spec.ver + 9, 8, 1, true);

    // Place data bits in upward/downward 2-column zigzag
    const allBits = [];
    for (const byte of codewords) {
      for (let b = 7; b >= 0; b--) allBits.push((byte >>> b) & 1);
    }

    let bitIdx = 0;
    let upward = true;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let step = 0; step < n; step++) {
        const r = upward ? n - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = right - dx;
          if (!isFunc[r][c]) {
            const bit = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
            mat[r][c] = bit;
          }
        }
      }
      upward = !upward;
    }

    // Evaluate masks 0..7 and select lowest penalty
    const maskFns = [
      (r, c) => (r + c) % 2 === 0,
      (r) => r % 2 === 0,
      (_, c) => c % 3 === 0,
      (r, c) => (r + c) % 3 === 0,
      (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
      (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
      (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
      (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
    ];

    function applyFormat(grid, maskId) {
      const fb = formatBits(maskId);
      // Primary around top-left
      const coords1 = [
        [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
        [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
      ];
      for (let i = 0; i < 15; i++) {
        const bit = (fb >>> (14 - i)) & 1;
        grid[coords1[i][0]][coords1[i][1]] = bit;
      }
      // Secondary split across bottom-left and top-right
      for (let i = 0; i < 7; i++) {
        grid[n - 1 - i][8] = (fb >>> (14 - i)) & 1;
      }
      for (let i = 7; i < 15; i++) {
        grid[8][n - 15 + i] = (fb >>> (14 - i)) & 1;
      }
    }

    function scorePenalty(grid) {
      let pen = 0;
      let dark = 0;
      for (let r = 0; r < n; r++) {
        let runRow = 1;
        let runCol = 1;
        for (let c = 0; c < n; c++) {
          if (grid[r][c]) dark++;
          if (c > 0) {
            if (grid[r][c] === grid[r][c - 1]) runRow++;
            else {
              if (runRow >= 5) pen += 3 + (runRow - 5);
              runRow = 1;
            }
            if (grid[c][r] === grid[c - 1][r]) runCol++;
            else {
              if (runCol >= 5) pen += 3 + (runCol - 5);
              runCol = 1;
            }
          }
          if (r > 0 && c > 0) {
            const v = grid[r][c];
            if (v === grid[r - 1][c] && v === grid[r][c - 1] && v === grid[r - 1][c - 1]) {
              pen += 3;
            }
          }
        }
        if (runRow >= 5) pen += 3 + (runRow - 5);
        if (runCol >= 5) pen += 3 + (runCol - 5);
      }
      const pct = (dark * 100) / (n * n);
      pen += Math.floor(Math.abs(pct - 50) / 5) * 10;
      return pen;
    }

    let bestGrid = null;
    let bestScore = Infinity;

    for (let m = 0; m < 8; m++) {
      const candidate = mat.map((row) => Int8Array.from(row));
      const fn = maskFns[m];
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (!isFunc[r][c] && fn(r, c)) {
            candidate[r][c] ^= 1;
          }
        }
      }
      applyFormat(candidate, m);
      const s = scorePenalty(candidate);
      if (s < bestScore) {
        bestScore = s;
        bestGrid = candidate;
      }
    }

    return bestGrid;
  }

  function generateMatrix(text) {
    const cleanText = String(text || "SITAERO");
    const bytes = encodeUTF8(cleanText);
    const spec = VERSIONS_M.find((v) => bytes.length + 2 <= v.dataBytes);
    const chosen = spec || VERSIONS_M[VERSIONS_M.length - 1];
    const trimmed = bytes.slice(0, chosen.dataBytes - 2);
    const codewords = buildCodewords(trimmed, chosen);
    return createMatrix(chosen, codewords);
  }

  function renderQRCodeSVG(text, sizePx = 164, darkColor = "#0B1D3A") {
    const grid = generateMatrix(text);
    const n = grid.length;
    const quiet = 3;
    const total = n + quiet * 2;
    let rects = "";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (grid[r][c] === 1) {
          rects += `<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges" role="img" aria-label="QR Code for ${text}">
      <rect width="${total}" height="${total}" fill="#FFFFFF"/>
      <g fill="${darkColor}">${rects}</g>
    </svg>`;
  }

  global.SITAeroQR = {
    generateMatrix,
    renderQRCodeSVG,
  };
})(window);
