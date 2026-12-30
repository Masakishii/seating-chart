/* 高解像度 Canvas → PDF 1.4 生成（A4 / A3・横/縦対応・日本語文字化けなし） */
(function (global) {
  'use strict';

  const FONT_FAMILY = '"Noto Sans CJK JP", "Noto Sans JP", "Hiragino Kaku Gothic ProN", "Hiragino Sans", "Yu Gothic UI", "Yu Gothic", "Meiryo", sans-serif';

  // PDF ポイント寸法 (1 pt = 1/72 inch)
  const PAPER_PT = {
    A4: { short: 595.28, long: 841.89 }, // 210 x 297 mm
    A3: { short: 841.89, long: 1190.55 }, // 297 x 420 mm
  };

  // ラスタライズ基準解像度 (px)
  // A4: ~220dpi, A3: ~190dpi（ファイルサイズと鮮明さのバランス）
  const PAPER_PX = {
    A4: { short: 1820, long: 2574 },
    A3: { short: 2224, long: 3145 },
  };

  const PAPER_MM = {
    A4: { short: 210, long: 297 },
    A3: { short: 297, long: 420 },
  };

  const THEME_STYLES = {
    wood: { bg: '#fdf5e4', border: '#c99848', text: '#5b3e11' },
    blue: { bg: '#edf4ff', border: '#5b8fd9', text: '#1d4078' },
    green: { bg: '#e9f9f1', border: '#449e74', text: '#165439' },
    slate: { bg: '#f1f4f8', border: '#748399', text: '#334155' },
    rose: { bg: '#fff0f3', border: '#cf6b83', text: '#7a2338' },
  };

  function roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function fitTextLines(ctx, text, maxW, maxLines) {
    const s = String(text || '').trim();
    if (!s) return [];
    if (ctx.measureText(s).width <= maxW) return [s];

    // 空白（苗字・名前）がある場合は優先的に改行
    const spaceParts = s.split(/[\s\u3000]+/);
    if (spaceParts.length >= 2 && maxLines >= 2) {
      const l1 = spaceParts[0];
      const l2 = spaceParts.slice(1).join(' ');
      if (ctx.measureText(l1).width <= maxW && ctx.measureText(l2).width <= maxW) {
        return [l1, l2];
      }
    }

    const lines = [];
    let cur = '';
    const chars = Array.from(s);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const next = cur + ch;
      if (ctx.measureText(next).width > maxW && cur.length > 0) {
        lines.push(cur);
        cur = ch;
        if (lines.length === maxLines - 1) {
          // 残りを末尾省略しつつ詰める
          let rem = cur + chars.slice(i + 1).join('');
          if (ctx.measureText(rem).width > maxW) {
            const remChars = Array.from(rem);
            while (remChars.length > 1 && ctx.measureText(remChars.join('') + '…').width > maxW) {
              remChars.pop();
            }
            rem = remChars.join('') + '…';
          }
          lines.push(rem);
          return lines;
        }
      } else {
        cur = next;
      }
    }
    if (cur) lines.push(cur);
    return lines.slice(0, maxLines);
  }

  function drawLockIcon(ctx, cx, cy, size, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(1.2, size * 0.14);
    const bw = size * 0.72;
    const bh = size * 0.52;
    const bx = cx - bw / 2;
    const by = cy - bh / 2 + size * 0.14;
    ctx.beginPath();
    ctx.arc(cx, by, bw * 0.28, Math.PI, 0, false);
    ctx.stroke();
    roundRect(ctx, bx, by, bw, bh, size * 0.12);
    ctx.fill();
    ctx.restore();
  }

  function getPaperSpec(paperSize, orientation) {
    const key = paperSize === 'A3' ? 'A3' : 'A4';
    const isPortrait = orientation === 'portrait';
    const pt = PAPER_PT[key];
    const px = PAPER_PX[key];
    const mm = PAPER_MM[key];
    return {
      paperSize: key,
      orientation: isPortrait ? 'portrait' : 'landscape',
      pageW: isPortrait ? pt.short : pt.long,
      pageH: isPortrait ? pt.long : pt.short,
      canvasW: isPortrait ? px.short : px.long,
      canvasH: isPortrait ? px.long : px.short,
      mmW: isPortrait ? mm.short : mm.long,
      mmH: isPortrait ? mm.long : mm.short,
    };
  }

  function formatDateJP(date) {
    const y = date.getFullYear();
    const m = date.getMonth() + 1;
    const d = date.getDate();
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `${y}年${m}月${d}日 ${hh}:${mm}`;
  }

  /**
   * 全机のバウンディングボックスを計算（はみ出しゼロ保証）
   */
  function computeContentBounds(state, stageW, stageH, opts, helpers) {
    if (!state.desks || state.desks.length === 0) {
      return { minX: 0, minY: 0, maxX: stageW, maxY: stageH };
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const d of state.desks) {
      const cx = d.x + d.w / 2;
      const cy = d.y + d.h / 2;
      const rad = ((d.angle || 0) * Math.PI) / 180;
      const cos = Math.abs(Math.cos(rad));
      const sin = Math.abs(Math.sin(rad));
      const rw = d.w * cos + d.h * sin;
      const rh = d.w * sin + d.h * cos;
      const extraSeat = d.type === 'round4' || d.type === 'round6' ? 60 : 36;
      minX = Math.min(minX, cx - rw / 2 - extraSeat);
      minY = Math.min(minY, cy - rh / 2 - extraSeat);
      maxX = Math.max(maxX, cx + rw / 2 + extraSeat);
      maxY = Math.max(maxY, cy + rh / 2 + extraSeat);
    }

    if (opts && opts.showRoomMeasure && helpers && helpers.getRoomGeometry) {
      const room = helpers.getRoomGeometry(state.room);
      minX = Math.min(minX, room.x);
      minY = Math.min(minY, room.y);
      maxX = Math.max(maxX, room.x + room.widthPx);
      maxY = Math.max(maxY, room.y + room.depthPx);
    }

    // 余白を付け、キャンバス外に置かれた家具もPDF内へ収める
    const pad = 28;
    minX -= pad;
    minY -= pad;
    maxX += pad;
    maxY += pad;
    if (maxX < minX + 100) maxX = minX + 100;
    if (maxY < minY + 100) maxY = minY + 100;
    return { minX, minY, maxX, maxY };
  }

  /**
   * 1ページ目: 座席表レイアウトの高解像度 Canvas 描画
   */
  function renderChartPage(state, opts, helpers) {
    const spec = getPaperSpec(opts.paperSize, opts.orientation);
    const { canvasW, canvasH } = spec;
    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasW, canvasH);

    // スケール基準（A4=1.0, A3=~1.22 で見やすい文字サイズ）
    const uiScale = spec.paperSize === 'A3' ? 1.22 : 1.0;
    const margin = Math.round(70 * uiScale);
    let topY = margin;

    const peopleMap = new Map(state.roster.map((p) => [p.id, p]));
    const seatMetaMap = helpers.getSeatMetaMap(state);
    const totalSeats = seatMetaMap.size;
    let assignedCount = 0;
    let lockedCount = 0;
    for (const [, info] of seatMetaMap.entries()) {
      if (info.seat.personId && peopleMap.has(info.seat.personId)) assignedCount++;
      if (info.seat.locked) lockedCount++;
    }

    // ヘッダー（タイトル・日付・統計・用紙サイズ）
    if (opts.showLegend) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(44 * uiScale)}px ${FONT_FAMILY}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText(state.title || '座席表', margin, topY);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#475569';
      ctx.font = `500 ${Math.round(20 * uiScale)}px ${FONT_FAMILY}`;
      ctx.fillText(`出力日: ${formatDateJP(new Date())}  [${spec.paperSize} ${spec.orientation === 'landscape' ? 'ヨコ' : 'タテ'}]`, canvasW - margin, topY + 6 * uiScale);

      ctx.font = `600 ${Math.round(20 * uiScale)}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#1e293b';
      ctx.fillText(`座席数 ${totalSeats} ／ 配置済 ${assignedCount} ／ 未配置 ${Math.max(0, state.roster.length - assignedCount)} ／ 固定 ${lockedCount}`, canvasW - margin, topY + 34 * uiScale);

      if (state.subtitle) {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#475569';
        ctx.font = `500 ${Math.round(22 * uiScale)}px ${FONT_FAMILY}`;
        ctx.fillText(state.subtitle, margin, topY + 54 * uiScale);
        topY += Math.round(92 * uiScale);
      } else {
        topY += Math.round(68 * uiScale);
      }

      // 区切り線
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(margin, topY);
      ctx.lineTo(canvasW - margin, topY);
      ctx.stroke();
      topY += Math.round(22 * uiScale);
    }

    // 下部凡例の高さ
    const groups = [];
    if (opts.showLegend) {
      const gSet = new Set();
      state.roster.forEach((p) => { if (p.group) gSet.add(p.group); });
      Array.from(gSet).forEach((g) => groups.push(g));
    }
    const footerH = opts.showLegend ? Math.round((groups.length > 0 ? 58 : 34) * uiScale) : Math.round(16 * uiScale);

    // 座席表エリア（机がはみ出さないよう全体バウンディングボックスをフィット）
    const areaX = margin;
    const areaY = topY;
    const areaW = canvasW - margin * 2;
    const areaH = canvasH - topY - margin - footerH;

    // 枠線
    roundRect(ctx, areaX, areaY, areaW, areaH, 14);
    ctx.fillStyle = '#fafbfd';
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.stroke();

    const bounds = computeContentBounds(state, helpers.STAGE_W, helpers.STAGE_H, opts, helpers);
    const contentW = Math.max(200, bounds.maxX - bounds.minX);
    const contentH = Math.max(150, bounds.maxY - bounds.minY);
    const innerPad = Math.round(24 * uiScale);
    const fitScale = Math.min((areaW - innerPad * 2) / contentW, (areaH - innerPad * 2) / contentH);
    const offsetX = areaX + (areaW - contentW * fitScale) / 2 - bounds.minX * fitScale;
    const offsetY = areaY + (areaH - contentH * fitScale) / 2 - bounds.minY * fitScale;

    ctx.save();
    // クリップして万一のはみ出しも防止
    roundRect(ctx, areaX + 2, areaY + 2, areaW - 4, areaH - 4, 12);
    ctx.clip();

    ctx.translate(offsetX, offsetY);
    ctx.scale(fitScale, fitScale);

    if (opts.showRoomMeasure) drawRoomMeasure(ctx, state, helpers);

    // ゾーン枠を最背面に、通常の机を前面に
    const orderedDesks = [...state.desks].sort((a, b) => {
      const az = a.type === 'zone' ? 0 : 1;
      const bz = b.type === 'zone' ? 0 : 1;
      return az - bz;
    });

    for (const desk of orderedDesks) {
      drawDesk(ctx, desk, opts, peopleMap, seatMetaMap, helpers);
    }

    ctx.restore();

    // 下部凡例・フッター
    if (opts.showLegend) {
      let lx = margin;
      const ly = canvasH - margin - Math.round(30 * uiScale);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';

      if (opts.showGroupColor && groups.length > 0) {
        ctx.font = `600 ${Math.round(17 * uiScale)}px ${FONT_FAMILY}`;
        ctx.fillStyle = '#475569';
        ctx.fillText('凡例:', lx, ly);
        lx += ctx.measureText('凡例:').width + 14 * uiScale;
        for (const g of groups.slice(0, 10)) {
          const gc = helpers.getGroupColor(g);
          ctx.fillStyle = gc.bg;
          ctx.strokeStyle = gc.border;
          ctx.lineWidth = 2;
          roundRect(ctx, lx, ly - 10 * uiScale, 20 * uiScale, 20 * uiScale, 4);
          ctx.fill();
          ctx.stroke();
          lx += 26 * uiScale;
          ctx.fillStyle = '#1e293b';
          ctx.fillText(g, lx, ly);
          lx += ctx.measureText(g).width + 20 * uiScale;
          if (lx > canvasW - margin - 200 * uiScale) break;
        }
      }

      if (opts.showLocks) {
        ctx.textAlign = 'right';
        ctx.font = `600 ${Math.round(16 * uiScale)}px ${FONT_FAMILY}`;
        ctx.fillStyle = '#92400e';
        const lockText = '固定席（シャッフル対象外）';
        ctx.fillText(lockText, canvasW - margin, ly);
        const tw = ctx.measureText(lockText).width;
        drawLockIcon(ctx, canvasW - margin - tw - 14 * uiScale, ly, 16 * uiScale, '#d97706');
      }
    }

    return canvas;
  }

  function drawRoomMeasure(ctx, state, helpers) {
    if (!helpers.getRoomGeometry) return;
    const g = helpers.getRoomGeometry(state.room);
    const majorEvery = Math.max(1, Math.ceil(Math.max(g.widthM, g.depthM) / 12));
    ctx.save();
    ctx.fillStyle = 'rgba(248,250,252,0.34)';
    ctx.fillRect(g.x, g.y, g.widthPx, g.depthPx);
    ctx.lineWidth = 1;
    for (let m = 1; m < g.widthM; m++) {
      const x = g.x + m * g.pxPerM;
      const major = m % majorEvery === 0;
      ctx.strokeStyle = major ? 'rgba(71,85,105,0.52)' : 'rgba(148,163,184,0.28)';
      ctx.lineWidth = major ? 1.4 : 0.8;
      ctx.beginPath();
      ctx.moveTo(x, g.y);
      ctx.lineTo(x, g.y + g.depthPx);
      ctx.stroke();
      if (major) {
        ctx.fillStyle = '#475569';
        ctx.font = `600 ${Math.max(9, Math.min(13, g.pxPerM * 0.1))}px ${FONT_FAMILY}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`${m}m`, x + 3, g.y + 3);
      }
    }
    for (let m = 1; m < g.depthM; m++) {
      const y = g.y + m * g.pxPerM;
      const major = m % majorEvery === 0;
      ctx.strokeStyle = major ? 'rgba(71,85,105,0.52)' : 'rgba(148,163,184,0.28)';
      ctx.lineWidth = major ? 1.4 : 0.8;
      ctx.beginPath();
      ctx.moveTo(g.x, y);
      ctx.lineTo(g.x + g.widthPx, y);
      ctx.stroke();
      if (major) {
        ctx.fillStyle = '#475569';
        ctx.font = `600 ${Math.max(9, Math.min(13, g.pxPerM * 0.1))}px ${FONT_FAMILY}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`${m}m`, g.x + 3, y + 3);
      }
    }
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 5]);
    ctx.strokeRect(g.x, g.y, g.widthPx, g.depthPx);
    ctx.setLineDash([]);
    ctx.fillStyle = '#334155';
    ctx.font = `700 ${Math.max(10, Math.min(14, g.pxPerM * 0.11))}px ${FONT_FAMILY}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${g.widthM}m × ${g.depthM}m`, g.x + g.widthPx - 6, g.y + g.depthPx - 5);
    ctx.restore();
  }

  function drawDesk(ctx, desk, opts, peopleMap, seatMetaMap, helpers) {
    const cx = desk.x + desk.w / 2;
    const cy = desk.y + desk.h / 2;
    const angle = ((desk.angle || 0) * Math.PI) / 180;
    const isFixture = helpers.isFixtureType(desk.type);
    const isRound = desk.type === 'round4' || desk.type === 'round6';

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.translate(-desk.w / 2, -desk.h / 2);

    if (desk.type === 'board') {
      roundRect(ctx, 0, 0, desk.w, desk.h, 4);
      ctx.fillStyle = '#1f4b3a';
      ctx.fill();
      ctx.strokeStyle = '#6b4e2e';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.min(18, Math.max(11, desk.h * 0.48))}px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(desk.label || '黒板', desk.w / 2, desk.h / 2);
      ctx.restore();
      return;
    }

    if (desk.type === 'podium') {
      roundRect(ctx, 0, 0, desk.w, desk.h, 7);
      ctx.fillStyle = '#dbeafe';
      ctx.fill();
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = '#1e3a8a';
      ctx.font = `700 ${Math.min(16, Math.max(11, desk.h * 0.34))}px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(desk.label || '教卓', desk.w / 2, desk.h / 2);
      ctx.restore();
      return;
    }

    if (desk.type === 'door') {
      ctx.save();
      roundRect(ctx, 0, 0, desk.w, desk.h, 5);
      ctx.fillStyle = '#fffbeb';
      ctx.fill();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#92400e';
      ctx.font = `700 12px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(desk.label || '入口', desk.w / 2, desk.h / 2);
      ctx.restore();
      return;
    }

    if (desk.type === 'zone') {
      ctx.save();
      roundRect(ctx, 0, 0, desk.w, desk.h, 8);
      ctx.fillStyle = 'rgba(99, 102, 241, 0.05)';
      ctx.fill();
      ctx.setLineDash([8, 5]);
      ctx.strokeStyle = '#818cf8';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#4338ca';
      ctx.font = `700 13px ${FONT_FAMILY}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(desk.label || 'エリア', 10, 7);
      ctx.restore();
      return;
    }

    if (desk.type === 'equipment' || desk.type === 'sign') {
      roundRect(ctx, 0, 0, desk.w, desk.h, desk.type === 'sign' ? 8 : 6);
      ctx.fillStyle = desk.type === 'sign' ? '#fff7ed' : '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = desk.type === 'sign' ? '#ea580c' : '#64748b';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = desk.type === 'sign' ? '#9a3412' : '#334155';
      ctx.font = `700 ${Math.min(16, Math.max(9, desk.h * 0.34))}px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(desk.label || (desk.type === 'sign' ? '案内' : '備品'), desk.w / 2, desk.h / 2);
      ctx.restore();
      return;
    }

    if (desk.type === 'decoration') {
      ctx.save();
      roundRect(ctx, 0, 0, desk.w, desk.h, 8);
      ctx.clip();
      ctx.fillStyle = '#fdf2f8';
      ctx.fillRect(0, 0, desk.w, desk.h);
      ctx.strokeStyle = 'rgba(192,38,130,0.35)';
      ctx.lineWidth = 8;
      for (let x = -desk.h; x < desk.w + desk.h; x += 22) {
        ctx.beginPath();
        ctx.moveTo(x, desk.h);
        ctx.lineTo(x + desk.h, 0);
        ctx.stroke();
      }
      ctx.restore();
      roundRect(ctx, 0, 0, desk.w, desk.h, 8);
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = '#c02682';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#86198f';
      ctx.font = `700 ${Math.min(14, Math.max(9, desk.h * 0.2))}px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(desk.label || '装飾', desk.w / 2, desk.h / 2);
      ctx.restore();
      return;
    }

    // 通常の机本体
    const theme = THEME_STYLES[desk.theme || 'wood'] || THEME_STYLES.wood;
    if (isRound) {
      ctx.beginPath();
      ctx.ellipse(desk.w / 2, desk.h / 2, desk.w / 2, desk.h / 2, 0, 0, Math.PI * 2);
      ctx.fillStyle = theme.bg;
      ctx.fill();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    } else {
      roundRect(ctx, 0, 0, desk.w, desk.h, 7);
      ctx.fillStyle = theme.bg;
      ctx.fill();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    if (desk.label && !isFixture) {
      ctx.fillStyle = theme.text;
      ctx.font = `700 10.5px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = isRound ? 'middle' : 'top';
      ctx.fillText(desk.label, desk.w / 2, isRound ? desk.h / 2 : 3);
    }

    // 座席スロットの描画
    const seats = desk.seats || [];
    const n = seats.length;
    if (n > 0) {
      if (isRound) {
        const rx = desk.w / 2 + 6;
        const ry = desk.h / 2 + 6;
        seats.forEach((seat, idx) => {
          const theta = (Math.PI * 2 * idx) / n - Math.PI / 2;
          const sx = desk.w / 2 + Math.cos(theta) * rx;
          const sy = desk.h / 2 + Math.sin(theta) * ry;
          drawSeatBox(ctx, sx - 28, sy - 18, 56, 36, seat, peopleMap, seatMetaMap, opts, helpers);
        });
      } else {
        const topPad = desk.label ? 17 : 5;
        const pad = 5;
        const gap = 3;
        const innerW = desk.w - pad * 2;
        const innerH = desk.h - topPad - pad;
        if (desk.seatSide === 'both' && n >= 2) {
          const topCount = Math.ceil(n / 2);
          const botCount = n - topCount;
          const cellH = (innerH - gap) / 2;
          for (let i = 0; i < topCount; i++) {
            const cw = (innerW - gap * (topCount - 1)) / topCount;
            drawSeatBox(ctx, pad + i * (cw + gap), topPad, cw, cellH, seats[i], peopleMap, seatMetaMap, opts, helpers);
          }
          for (let i = 0; i < botCount; i++) {
            const cw = (innerW - gap * (botCount - 1)) / botCount;
            drawSeatBox(ctx, pad + i * (cw + gap), topPad + cellH + gap, cw, cellH, seats[topCount + i], peopleMap, seatMetaMap, opts, helpers);
          }
        } else {
          const cw = (innerW - gap * (n - 1)) / n;
          for (let i = 0; i < n; i++) {
            drawSeatBox(ctx, pad + i * (cw + gap), topPad, cw, innerH, seats[i], peopleMap, seatMetaMap, opts, helpers);
          }
        }
      }
    }

    ctx.restore();
  }

  function drawSeatBox(ctx, x, y, w, h, seat, peopleMap, seatMetaMap, opts, helpers) {
    const angleValue = Number(seat.angle);
    const angle = Number.isFinite(angleValue) ? angleValue : 0;
    const scaleValue = Number(seat.scale);
    const seatScale = Number.isFinite(scaleValue) && scaleValue > 0
      ? Math.max(0.7, Math.min(1.4, scaleValue / 100))
      : 1;
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.scale(seatScale, seatScale);
    x = -w / 2;
    y = -h / 2;

    const person = seat.personId ? peopleMap.get(seat.personId) : null;
    const meta = seatMetaMap.get(seat.id);
    const seatNo = meta ? meta.seatNo : '';
    const isLocked = Boolean(seat.locked);
    const useGroup = Boolean(opts.showGroupColor && person && person.group);
    const gc = useGroup ? helpers.getGroupColor(person.group) : null;

    roundRect(ctx, x, y, w, h, 5);
    if (isLocked) {
      ctx.fillStyle = gc ? gc.bg : '#fffbeb';
      ctx.fill();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (gc) {
      ctx.fillStyle = gc.bg;
      ctx.fill();
      ctx.strokeStyle = gc.border;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(100,116,139,0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    if (opts.showSeatNo && seatNo !== '') {
      ctx.fillStyle = '#64748b';
      ctx.font = `700 ${Math.max(8, Math.min(10, h * 0.2))}px ${FONT_FAMILY}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(String(seatNo), x + 3, y + 2);
    }

    if (opts.showLocks && isLocked) {
      drawLockIcon(ctx, x + w - 8, y + 8, Math.min(11, Math.max(8, h * 0.22)), '#d97706');
    }

    if (person) {
      const availW = Math.max(16, w - 8);
      const hasGroup = Boolean(person.group && h >= 42);
      const nameMaxH = hasGroup ? h - 22 : h - 14;
      let fontSize = Math.min(14, Math.max(8.5, Math.min(w * 0.2, nameMaxH * 0.44)));
      ctx.font = `700 ${fontSize}px ${FONT_FAMILY}`;
      let lines = fitTextLines(ctx, person.name, availW, 2);
      while (lines.length === 2 && fontSize > 8 && fontSize * 2.35 > nameMaxH) {
        fontSize -= 0.5;
        ctx.font = `700 ${fontSize}px ${FONT_FAMILY}`;
        lines = fitTextLines(ctx, person.name, availW, 2);
      }

      const lineH = fontSize * 1.18;
      const totalH = lines.length * lineH;
      const startY = y + h / 2 - totalH / 2 + lineH / 2 + (opts.showSeatNo ? 2 : 0) - (hasGroup ? 4 : 0);

      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, x + w / 2, startY + idx * lineH);
      });

      if (hasGroup) {
        ctx.fillStyle = '#334155';
        ctx.font = `600 ${Math.max(7.5, Math.min(9.5, fontSize - 2))}px ${FONT_FAMILY}`;
        const gText = fitTextLines(ctx, person.group, availW, 1)[0] || '';
        ctx.fillText(gText, x + w / 2, y + h - 7);
      }
    } else {
      ctx.fillStyle = '#94a3b8';
      ctx.font = `500 ${Math.max(8.5, Math.min(10.5, h * 0.22))}px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('空席', x + w / 2, y + h / 2 + 2);
    }
    ctx.restore();
  }

  /**
   * 2ページ目以降: 座席割当一覧表ページを描画
   */
  function renderRosterPages(state, opts, helpers) {
    const spec = getPaperSpec(opts.paperSize, opts.orientation);
    const { canvasW, canvasH } = spec;
    const uiScale = spec.paperSize === 'A3' ? 1.22 : 1.0;
    const margin = Math.round(70 * uiScale);
    const peopleMap = new Map(state.roster.map((p) => [p.id, p]));
    const seatMetaList = helpers.getOrderedSeats(state);

    const rows = seatMetaList.map((info) => {
      const person = info.seat.personId ? peopleMap.get(info.seat.personId) : null;
      return {
        seatNo: String(info.seatNo),
        deskLabel: info.desk.label || helpers.getDeskTypeName(info.desk.type),
        name: person ? person.name : '（空席）',
        kana: person ? (person.kana || '') : '',
        group: person ? (person.group || '') : '',
        note: person ? (person.note || '') : '',
        status: info.seat.locked ? '固定' : (person ? '配置済' : '空席'),
      };
    });

    const assignedIds = new Set(seatMetaList.map((i) => i.seat.personId).filter(Boolean));
    const unassigned = state.roster.filter((p) => !assignedIds.has(p.id));
    unassigned.forEach((p) => {
      rows.push({
        seatNo: '—',
        deskLabel: '未配置',
        name: p.name,
        kana: p.kana || '',
        group: p.group || '',
        note: p.note || '',
        status: '未配置',
      });
    });

    const cols = [
      { key: 'seatNo', label: '席番', ratio: 0.08, align: 'center' },
      { key: 'deskLabel', label: '机・場所', ratio: 0.17, align: 'left' },
      { key: 'name', label: '氏名', ratio: 0.21, align: 'left' },
      { key: 'kana', label: 'ふりがな', ratio: 0.19, align: 'left' },
      { key: 'group', label: 'グループ', ratio: 0.13, align: 'left' },
      { key: 'note', label: '備考', ratio: 0.13, align: 'left' },
      { key: 'status', label: '状態', ratio: 0.09, align: 'center' },
    ];

    const tableW = canvasW - margin * 2;
    const headerY = margin + Math.round(70 * uiScale);
    const rowH = Math.round(42 * uiScale);
    const headH = Math.round(44 * uiScale);
    const rowsPerPage = Math.max(10, Math.floor((canvasH - headerY - margin - headH - 30 * uiScale) / rowH));

    const pages = [];
    for (let start = 0; start < rows.length; start += rowsPerPage) {
      const slice = rows.slice(start, start + rowsPerPage);
      const canvas = document.createElement('canvas');
      canvas.width = canvasW;
      canvas.height = canvasH;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvasW, canvasH);

      const pageIdx = Math.floor(start / rowsPerPage) + 1;
      const totalPages = Math.ceil(rows.length / rowsPerPage);

      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(32 * uiScale)}px ${FONT_FAMILY}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`${state.title || '座席表'} — 座席割当一覧`, margin, margin);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#475569';
      ctx.font = `500 ${Math.round(18 * uiScale)}px ${FONT_FAMILY}`;
      ctx.fillText(`${formatDateJP(new Date())}  (${pageIdx}/${totalPages}) [${spec.paperSize}]`, canvasW - margin, margin + 8 * uiScale);

      // テーブルヘッダー
      let cx = margin;
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(margin, headerY, tableW, headH);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(margin, headerY, tableW, headH);

      ctx.font = `700 ${Math.round(18 * uiScale)}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#1e293b';
      ctx.textBaseline = 'middle';
      cols.forEach((col, i) => {
        const cw = tableW * col.ratio;
        if (i > 0) {
          ctx.beginPath();
          ctx.moveTo(cx, headerY);
          ctx.lineTo(cx, headerY + headH);
          ctx.stroke();
        }
        ctx.textAlign = col.align;
        const tx = col.align === 'center' ? cx + cw / 2 : cx + 10 * uiScale;
        ctx.fillText(col.label, tx, headerY + headH / 2);
        cx += cw;
      });

      // 行
      slice.forEach((r, rIdx) => {
        const ry = headerY + headH + rIdx * rowH;
        ctx.fillStyle = r.status === '未配置' ? '#fff7ed' : (rIdx % 2 === 1 ? '#f8fafc' : '#ffffff');
        ctx.fillRect(margin, ry, tableW, rowH);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(margin, ry, tableW, rowH);

        let rx = margin;
        cols.forEach((col, cIdx) => {
          const cw = tableW * col.ratio;
          if (cIdx > 0) {
            ctx.beginPath();
            ctx.moveTo(rx, ry);
            ctx.lineTo(rx, ry + rowH);
            ctx.stroke();
          }
          ctx.font = `${col.key === 'name' || col.key === 'seatNo' ? '700' : '500'} ${Math.round(17 * uiScale)}px ${FONT_FAMILY}`;
          if (r.status === '固定' && col.key === 'status') ctx.fillStyle = '#b45309';
          else if (r.status === '未配置' && col.key === 'status') ctx.fillStyle = '#c2410c';
          else if (r.name === '（空席）' && col.key === 'name') ctx.fillStyle = '#94a3b8';
          else ctx.fillStyle = '#0f172a';

          ctx.textAlign = col.align;
          const tx = col.align === 'center' ? rx + cw / 2 : rx + 10 * uiScale;
          const txt = fitTextLines(ctx, r[col.key], cw - 16 * uiScale, 1)[0] || '';
          ctx.fillText(txt, tx, ry + rowH / 2);
          rx += cw;
        });
      });

      pages.push(canvas);
    }

    return pages;
  }

  function dataUrlToUint8Array(dataUrl) {
    const base64 = dataUrl.split(',')[1];
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  /**
   * 複数 JPEG Canvas 配列から純粋 JS で準拠 PDF 1.4 バイナリを生成
   */
  function buildPdfFromCanvases(canvases, pageW, pageH) {
    const encoder = new TextEncoder();
    const chunks = [];
    const offsets = [0]; // 1-indexed
    let byteLen = 0;

    function pushBytes(arr) {
      chunks.push(arr);
      byteLen += arr.length;
    }

    function pushStr(str) {
      pushBytes(encoder.encode(str));
    }

    pushBytes(new Uint8Array([
      0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a,
      0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a,
    ]));

    // Object 1: Catalog, Object 2: Pages
    // Per page i: 3 objects => imageObj, contentObj, pageObj
    const pageObjIds = [];
    const totalObjs = 2 + canvases.length * 3;
    const objContents = new Array(totalObjs + 1);

    let nextId = 3;
    const jpegMeta = [];
    for (const c of canvases) {
      const jpgDataUrl = c.toDataURL('image/jpeg', 0.92);
      const jpgBytes = dataUrlToUint8Array(jpgDataUrl);
      const imgId = nextId++;
      const contentId = nextId++;
      const pageId = nextId++;
      pageObjIds.push(pageId);
      jpegMeta.push({ w: c.width, h: c.height, jpgBytes, imgId, contentId, pageId });
    }

    objContents[1] = () => {
      pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    };
    objContents[2] = () => {
      const kids = pageObjIds.map((id) => `${id} 0 R`).join(' ');
      pushStr(`2 0 obj\n<< /Type /Pages /Kids [ ${kids} ] /Count ${pageObjIds.length} >>\nendobj\n`);
    };

    for (const meta of jpegMeta) {
      const { w, h, jpgBytes, imgId, contentId, pageId } = meta;
      objContents[imgId] = () => {
        pushStr(`${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpgBytes.length} >>\nstream\n`);
        pushBytes(jpgBytes);
        pushStr('\nendstream\nendobj\n');
      };
      const streamCmd = `q\n${pageW.toFixed(2)} 0 0 ${pageH.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
      const streamBytes = encoder.encode(streamCmd);
      objContents[contentId] = () => {
        pushStr(`${contentId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`);
        pushBytes(streamBytes);
        pushStr('endstream\nendobj\n');
      };
      objContents[pageId] = () => {
        pushStr(`${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`);
      };
    }

    for (let id = 1; id <= totalObjs; id++) {
      offsets[id] = byteLen;
      objContents[id]();
    }

    const xrefOffset = byteLen;
    pushStr(`xref\n0 ${totalObjs + 1}\n`);
    pushStr('0000000000 65535 f \n');
    for (let id = 1; id <= totalObjs; id++) {
      pushStr(String(offsets[id]).padStart(10, '0') + ' 00000 n \n');
    }
    pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

    return new Blob(chunks, { type: 'application/pdf' });
  }

  function renderAllPages(state, opts, helpers) {
    const spec = getPaperSpec(opts.paperSize, opts.orientation);
    let canvases = [renderChartPage(state, opts, helpers)];
    if (opts.includeList && (state.roster.length > 0 || state.desks.length > 0)) {
      canvases.push(...renderRosterPages(state, opts, helpers));
    }
    if (opts.colorMode === 'monochrome') canvases = canvases.map(toGrayscaleCanvas);
    return { spec, canvases };
  }

  function toGrayscaleCanvas(source) {
    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    const ctx = canvas.getContext('2d');
    ctx.filter = 'grayscale(1) contrast(1.16)';
    ctx.drawImage(source, 0, 0);
    ctx.filter = 'none';
    return canvas;
  }

  function renderChartPreview(state, opts, helpers) {
    const canvas = renderChartPage(state, opts, helpers);
    return opts.colorMode === 'monochrome' ? toGrayscaleCanvas(canvas) : canvas;
  }

  function exportPdf(state, opts, helpers) {
    const { spec, canvases } = renderAllPages(state, opts, helpers);
    const blob = buildPdfFromCanvases(canvases, spec.pageW, spec.pageH);

    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
    const safeTitle = String(state.title || '座席表').replace(/[\\/:*?"<>|]/g, '_').trim() || '座席表';
    const filename = `${safeTitle}_${spec.paperSize}_${stamp}.pdf`;

    global.SeatingParsers.downloadBlob(blob, filename);
    return { filename, pages: canvases.length, bytes: blob.size, paperSize: spec.paperSize, orientation: spec.orientation };
  }

  /**
   * ブラウザ印刷用シート（A4/A3・縦/横）を生成して @page を動的設定し印刷
   */
  function printChart(state, opts, helpers) {
    const { spec, canvases } = renderAllPages(state, opts, helpers);

    let styleEl = document.getElementById('dynamicPrintPageStyle');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'dynamicPrintPageStyle';
      document.head.appendChild(styleEl);
    }
    const innerW = spec.mmW - 12;
    const innerH = spec.mmH - 12;
    styleEl.textContent = `@media print { @page { size: ${spec.paperSize} ${spec.orientation}; margin: 6mm; } .print-sheet-page { width: ${innerW}mm; height: ${innerH}mm; overflow: hidden; page-break-inside: avoid; break-inside: avoid; } .print-sheet-page img { max-width: ${innerW}mm; max-height: ${innerH}mm; width: auto; height: auto; object-fit: contain; } }`;

    let root = document.getElementById('printSheetRoot');
    if (!root) {
      root = document.createElement('div');
      root.id = 'printSheetRoot';
      root.className = 'print-sheet-root';
      document.body.appendChild(root);
    }
    root.innerHTML = '';

    for (const c of canvases) {
      const pageDiv = document.createElement('div');
      pageDiv.className = 'print-sheet-page';
      const img = document.createElement('img');
      img.src = c.toDataURL('image/jpeg', 0.92);
      img.alt = state.title || '座席表';
      pageDiv.appendChild(img);
      root.appendChild(pageDiv);
    }

    // 画像読み込み後に印刷ダイアログを開く
    setTimeout(() => {
      global.print();
    }, 80);

    return { pages: canvases.length, paperSize: spec.paperSize, orientation: spec.orientation };
  }

  global.SeatingPdf = {
    getPaperSpec,
    renderChartPreview,
    renderAllPages,
    exportPdf,
    printChart,
  };
})(window);
