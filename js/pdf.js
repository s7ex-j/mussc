// Partitura en PDF: OpenSheetMusicDisplay la reparte en hojas A4 y aquí cada trazo pasa a PDF, sin convertirla en imagen.
const Pdf = (() => {
  const W = 595.28,
    H = 841.89,
    n2 = x => +x.toFixed(2);
  // Windows-1252, la codificación de las fuentes que todo lector de PDF trae
  const RAROS = { '–': 150, '—': 151, '‘': 145, '’': 146, '“': 147, '”': 148, '…': 133, '•': 149 };
  const texto = s =>
    [
      ...s
        .normalize('NFC')
        .replace(/♭/g, 'b')
        .replace(/♯/g, '#')
        .replace(/\u00a0/g, ' '),
    ]
      .map(c => {
        const k = RAROS[c] || c.charCodeAt(0);
        return '()\\'.includes(c) ? '\\' + c : k < 32 || k > 255 ? '?' : k < 127 ? c : '\\' + k.toString(8).padStart(3, '0');
      })
      .join('');
  const pinta = document.createElement('canvas').getContext('2d');
  const FU = { F1: '"Times New Roman",Times,serif', F2: 'Helvetica,Arial,sans-serif', F3: 'bold 1px Helvetica' };
  const ancho = (s, f, tam) => {
    pinta.font = f === 'F3' ? 'bold 100px Helvetica,Arial,sans-serif' : `100px ${FU[f]}`;
    return (pinta.measureText(s).width * tam) / 100;
  };
  // el lienzo traduce cualquier color de CSS a #rrggbb
  const rgb = c => {
    pinta.fillStyle = '#000000';
    pinta.fillStyle = c;
    return (/^#(..)(..)(..)$/.exec(pinta.fillStyle) || [0, 0, 0, 0]).slice(1).map(x => n2(parseInt(x, 16) / 255));
  };

  // Un SVG de una hoja → instrucciones de dibujo
  function hoja(svg, extra) {
    const vb = svg.viewBox.baseVal,
      e = W / vb.width,
      o = [`${n2(e * 1000) / 1000} 0 0 ${-n2(e * 1000) / 1000} 0 ${H} cm`],
      tx = ({ s, x, y, f = 'F1', t, c = '#000000', al }) => {
        const x0 = al === 'c' ? x - ancho(s, f, t) / 2 : al === 'd' ? x - ancho(s, f, t) : x;
        o.push(`BT ${rgb(c).join(' ')} rg /${f} ${n2(t)} Tf 1 0 0 -1 ${n2(x0)} ${n2(y)} Tm (${texto(s)}) Tj ET`);
      };
    for (const g of svg.querySelectorAll('path,rect,text')) {
      const a = k => g.closest(`[${k}]`)?.getAttribute(k);
      if (a('visibility') === 'hidden') continue;
      const fi = a('fill') || '#000000',
        st = a('stroke') || 'none',
        num = k => parseFloat(g.getAttribute(k)) || 0;
      if (g.tagName === 'text') {
        const z = a('font-size') || '10px',
          t = parseFloat(z) * (/pt/.test(z) ? 4 / 3 : 1);
        tx({
          s: g.textContent,
          x: num('x'),
          y: num('y'),
          t,
          f: /times|serif/i.test(a('font-family') || '') && !/sans/i.test(a('font-family')) ? 'F1' : 'F2',
          al: { middle: 'c', end: 'd' }[a('text-anchor')],
        });
        continue;
      }
      const L = !['none', 'transparent'].includes(fi),
        S = !['none', 'transparent'].includes(st) && +a('stroke-width') !== 0;
      if (!L && !S) continue;
      let d = '';
      if (g.tagName === 'rect') d = `${n2(num('x'))} ${n2(num('y'))} ${n2(num('width'))} ${n2(num('height'))} re`;
      else {
        let u = [0, 0];
        for (const [, k, v] of (g.getAttribute('d') || '').matchAll(/([MLCQZ])([^MLCQZ]*)/gi)) {
          let p = (v.match(/-?[\d.]+(?:e-?\d+)?/gi) || []).map(Number),
            op = { M: 'm', L: 'l', C: 'c', Q: 'c', Z: 'h' }[k.toUpperCase()];
          // la curva de un control, escrita con dos
          if (k === 'Q')
            p = [0, 1]
              .map(q => (u[q] + 2 * p[q]) / 3)
              .concat(
                [0, 1].map(q => (p[q + 2] + 2 * p[q]) / 3),
                p.slice(2),
              );
          if (p.length) u = p.slice(-2);
          d += (p.length ? p.map(n2).join(' ') + ' ' : '') + op + ' ';
        }
      }
      if (!d) continue;
      if (L) o.push(rgb(fi).join(' ') + ' rg');
      if (S) o.push(rgb(st).join(' ') + ' RG', n2(parseFloat(a('stroke-width')) || 1) + ' w');
      o.push(d + (L && S ? ' B' : L ? ' f' : ' S'));
    }
    extra.forEach(tx);
    return o.join('\n');
  }

  async function arma(hojas, titulo) {
    const cod = new TextEncoder(),
      partes = [],
      pos = [];
    let n = 0;
    const pon = x => {
        const b = typeof x === 'string' ? cod.encode(x) : x;
        partes.push(b);
        n += b.length;
      },
      obj = (i, x, flujo) => {
        pos[i] = n;
        pon(`${i} 0 obj\n${x}\n`);
        if (flujo) {
          pon('stream\n');
          pon(flujo);
          pon('\nendstream\n');
        }
        pon('endobj\n');
      };
    pon('%PDF-1.4\n');
    pon(Uint8Array.of(37, 226, 227, 207, 211, 10));
    obj(1, '<</Type/Catalog/Pages 2 0 R>>');
    obj(2, `<</Type/Pages/Count ${hojas.length}/Kids[${hojas.map((_, i) => `${7 + 2 * i} 0 R`).join(' ')}]>>`);
    ['Times-Roman', 'Helvetica', 'Helvetica-Bold'].forEach((f, i) =>
      obj(3 + i, `<</Type/Font/Subtype/Type1/BaseFont/${f}/Encoding/WinAnsiEncoding>>`),
    );
    obj(6, `<</Title(${texto(titulo)})/Creator(Mussc)>>`);
    for (const [i, h] of hojas.entries()) {
      let b = cod.encode(h),
        fl = '';
      if (window.CompressionStream) {
        b = new Uint8Array(
          await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer(),
        );
        fl = '/Filter/FlateDecode';
      }
      obj(
        7 + 2 * i,
        `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</Font<</F1 3 0 R/F2 4 0 R/F3 5 0 R>>>>/Contents ${8 + 2 * i} 0 R>>`,
      );
      obj(8 + 2 * i, `<</Length ${b.length}${fl}>>`, b);
    }
    const x = n;
    pon(
      `xref\n0 ${pos.length}\n0000000000 65535 f \n${pos
        .slice(1)
        .map(p => String(p).padStart(10, '0') + ' 00000 n \n')
        .join('')}trailer\n<</Size ${pos.length}/Root 1 0 R/Info 6 0 R>>\nstartxref\n${x}\n%%EOF`,
    );
    return new Blob(partes, { type: 'application/pdf' });
  }

  // xml: partitura; sub: línea bajo el título; marcas: [{t, n}] en segundos; hora: redondas·4 → segundos; propia: la escribió la app
  async function deXml({ xml, titulo, sub, marcas, hora, propia }) {
    // los números de la zampoña ocupan más ancho
    const tubos = propia && /<lyric number="2"/.test(xml);
    if (propia) {
      let k = 0;
      xml = xml.replace(/<print new-system="yes"\/>/g, '').replace(/<part id=|<measure [^>]*>/g, x => {
        if (x[1] === 'p') k = 0;
        else if (k++ && (k - 1) % (tubos ? 3 : 4) === 0) return x + '<print new-system="yes"/>';
        return x;
      });
    }
    const caja = document.createElement('div');
    caja.style.cssText = 'position:fixed;left:-3000px;top:0;width:794px;background:#fff';
    document.body.append(caja);
    try {
      const m = new opensheetmusicdisplay.OpenSheetMusicDisplay(caja, {
        autoResize: false,
        backend: 'svg',
        pageFormat: 'A4_P',
        drawingParameters: 'compacttight',
        drawTitle: true,
        drawPartNames: /<score-part id="P2"/.test(xml),
        drawPartAbbreviations: false,
        autoBeam: true,
        followCursor: false,
        newSystemFromXML: propia,
      });
      await m.load(
        xml
          .replace(/<direction placement="above"><direction-type><rehearsal>.*?<\/direction>/g, '')
          .replace(/<work-title>[^]*?<\/work-title>/, '<work-title>~</work-title>'),
      );
      Object.assign(m.EngravingRules, {
        PageLeftMargin: 7,
        PageRightMargin: 6,
        PageTopMargin: 7,
        PageTopMarginNarrow: 9,
        PageBottomMargin: 8,
        TitleTopDistance: 6,
        TitleBottomDistance: 1,
        MinSkyBottomDistBetweenSystems: 7,
        MinimumDistanceBetweenSystems: 7,
      });
      m.zoom = tubos ? 0.58 : 0.68;
      m.render();
      const svgs = [...caja.querySelectorAll('svg')],
        ex = svgs.map(() => []),
        an = svgs[0].viewBox.baseVal.width,
        al = svgs[0].viewBox.baseVal.height;
      // el título lo escribe la app: el del motor es solo un hueco
      const hueco = [...svgs[0].querySelectorAll('text')].find(t => t.textContent.trim() === '~');
      hueco?.remove();
      const tt = Math.min(40, (40 * (an - 160)) / Math.max(1, ancho(titulo, 'F3', 40)));
      ex[0].push({ s: titulo, x: 70, y: 96, f: 'F3', t: tt });
      if (sub) ex[0].push({ s: sub, x: 70, y: 126, f: 'F2', t: 18, c: '#545b68' });
      svgs.forEach((_, i) => {
        ex[i].push({
          s: i ? `${titulo}, ${i + 1} de ${svgs.length}` : `1 de ${svgs.length}`,
          x: an - 60,
          y: al - 40,
          f: 'F2',
          t: 14,
          c: '#545b68',
          al: 'd',
        });
      });
      // nombre de cada parte, sobre el compás donde empieza
      const cs = m.GraphicSheet.MeasureList.map(l => l.find(Boolean))
        .filter(Boolean)
        .map(g => ({ t: hora(g.parentSourceMeasure.AbsoluteTimestamp.RealValue * 4), g }));
      for (const x of marcas || []) {
        const k = cs.reduce((a, b) => (Math.abs(b.t - x.t) < Math.abs(a.t - x.t) ? b : a), cs[0]);
        if (!k) continue;
        const p = k.g.PositionAndShape.AbsolutePosition,
          pg = m.GraphicSheet.MusicPages.indexOf(k.g.ParentMusicSystem.Parent);
        ex[pg]?.push({ s: x.n, x: p.x * 10, y: p.y * 10 - 66, f: 'F3', t: 17, c: '#c8102e' });
      }
      return await arma(
        svgs.map((s, i) => hoja(s, ex[i])),
        titulo,
      );
    } finally {
      caja.remove();
    }
  }
  return { deXml };
})();
