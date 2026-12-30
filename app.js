/* 座席表メーカー メインコントローラー */
(function () {
  'use strict';

  const STORAGE_KEY = 'seating_chart_app_v1';
  const STAGE_W = 1080;
  const STAGE_H = 720;
  const GRID_SIZE = 20;
  const MAX_HISTORY = 40;

  const DESK_DEFS = {
    single: { name: '教室机 (1人)', w: 120, h: 74, seats: 1, theme: 'wood', fixture: false, seatSide: 'bottom', label: '' },
    pair:   { name: 'ペア机 (2人)', w: 200, h: 74, seats: 2, theme: 'wood', fixture: false, seatSide: 'bottom', label: '' },
    long3:  { name: '長机 (3人)',   w: 280, h: 74, seats: 3, theme: 'blue', fixture: false, seatSide: 'bottom', label: '長机' },
    long4:  { name: '長机 (4人)',   w: 340, h: 74, seats: 4, theme: 'blue', fixture: false, seatSide: 'bottom', label: '長机' },
    round4: { name: '円卓 (4人)',   w: 120, h: 120, seats: 4, theme: 'green', fixture: false, seatSide: 'round', label: '円卓' },
    round6: { name: '円卓 (6人)',   w: 150, h: 150, seats: 6, theme: 'green', fixture: false, seatSide: 'round', label: '円卓' },
    podium: { name: '教卓・演台',   w: 140, h: 48, seats: 0, theme: 'blue', fixture: true, seatSide: 'none', label: '教卓' },
    board:  { name: '黒板・画面',   w: 440, h: 34, seats: 0, theme: 'slate', fixture: true, seatSide: 'none', label: '黒板 ／ ホワイトボード' },
    door:   { name: '入口・扉',     w: 84,  h: 34, seats: 0, theme: 'wood', fixture: true, seatSide: 'none', label: '入口' },
    zone:   { name: 'エリア枠',     w: 260, h: 180, seats: 0, theme: 'slate', fixture: true, seatSide: 'none', label: 'エリア' },
    equipment: { name: '備品',       w: 120, h: 80, seats: 0, theme: 'slate', fixture: true, seatSide: 'none', label: '備品' },
    sign:      { name: '案内サイン', w: 180, h: 50, seats: 0, theme: 'wood', fixture: true, seatSide: 'none', label: '案内' },
    decoration:{ name: '模様飾り',   w: 200, h: 120, seats: 0, theme: 'rose', fixture: true, seatSide: 'none', label: '装飾' },
  };

  const GROUP_PALETTE = [
    { bg: '#e0f2fe', border: '#38bdf8', dot: '#0284c7' },
    { bg: '#dcfce7', border: '#4ade80', dot: '#16a34a' },
    { bg: '#fef3c7', border: '#fbbf24', dot: '#d97706' },
    { bg: '#fce7f3', border: '#f472b6', dot: '#db2777' },
    { bg: '#ede9fe', border: '#a78bfa', dot: '#7c3aed' },
    { bg: '#ffedd5', border: '#fb923c', dot: '#ea580c' },
    { bg: '#e0e7ff', border: '#818cf8', dot: '#4f46e5' },
    { bg: '#ccfbf1', border: '#2dd4bf', dot: '#0d9488' },
  ];

  const SAMPLE_ROSTER_18 = [
    { name: '佐藤 健太', kana: 'さとう けんた', group: 'A班', note: '' },
    { name: '鈴木 美咲', kana: 'すずき みさき', group: 'A班', note: '' },
    { name: '高橋 翔太', kana: 'たかはし しょうた', group: 'A班', note: '班長' },
    { name: '田中 結衣', kana: 'たなか ゆい', group: 'A班', note: '' },
    { name: '伊藤 大輔', kana: 'いとう だいすけ', group: 'A班', note: '' },
    { name: '渡辺 さくら', kana: 'わたなべ さくら', group: 'B班', note: '' },
    { name: '山本 拓海', kana: 'やまもと たくみ', group: 'B班', note: '班長' },
    { name: '中村 陽菜', kana: 'なかむら ひな', group: 'B班', note: '' },
    { name: '小林 陸', kana: 'こばやし りく', group: 'B班', note: '' },
    { name: '加藤 優奈', kana: 'かとう ゆうな', group: 'B班', note: '' },
    { name: '吉田 悠斗', kana: 'よしだ ゆうと', group: 'C班', note: '' },
    { name: '山田 莉子', kana: 'やまだ りこ', group: 'C班', note: '班長' },
    { name: '佐々木 蓮', kana: 'ささき れん', group: 'C班', note: '' },
    { name: '山口 彩花', kana: 'やまぐち あやか', group: 'C班', note: '' },
    { name: '松本 颯太', kana: 'まつもと そうた', group: 'C班', note: '' },
    { name: '井上 葵', kana: 'いのうえ あおい', group: '運営', note: '司会' },
    { name: '木村 匠', kana: 'きむら たくみ', group: '運営', note: '記録' },
    { name: '林 真央', kana: 'はやし まお', group: '運営', note: '前列希望' },
  ];

  // ===== ユーティリティ =====
  let idSeq = 1;
  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${(idSeq++).toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function snap(val, enabled) {
    return enabled ? Math.round(val / GRID_SIZE) * GRID_SIZE : Math.round(val);
  }

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function isFixtureType(type) {
    return Boolean(DESK_DEFS[type] && DESK_DEFS[type].fixture);
  }

  function getDeskTypeName(type) {
    return (DESK_DEFS[type] && DESK_DEFS[type].name) || '机';
  }

  function normalizeSeatTransform(seat = {}) {
    const angleValue = Number(seat.angle);
    const scaleValue = Number(seat.scale);
    const angle = Number.isFinite(angleValue) ? ((angleValue % 360) + 360) % 360 : 0;
    const scale = Number.isFinite(scaleValue) && scaleValue > 0
      ? Math.max(70, Math.min(140, scaleValue))
      : 100;
    return { ...seat, angle, scale };
  }

  function createDesk(type, x, y, overrides = {}) {
    const def = DESK_DEFS[type] || DESK_DEFS.single;
    const seatCount = overrides.seatCount !== undefined ? overrides.seatCount : def.seats;
    const seats = [];
    for (let i = 0; i < seatCount; i++) {
      seats.push({ id: uid('s'), personId: null, locked: false, angle: 0, scale: 100 });
    }
    return {
      id: uid('d'),
      type,
      x: Math.round(x),
      y: Math.round(y),
      w: overrides.w !== undefined ? Math.round(overrides.w) : def.w,
      h: overrides.h !== undefined ? Math.round(overrides.h) : def.h,
      angle: overrides.angle || 0,
      theme: overrides.theme || def.theme,
      seatSide: overrides.seatSide || def.seatSide,
      label: overrides.label !== undefined ? overrides.label : def.label,
      seats: Array.isArray(overrides.seats) ? overrides.seats.map(normalizeSeatTransform) : seats,
    };
  }

  function getGroupColor(groupName) {
    if (!groupName) return GROUP_PALETTE[0];
    const seen = [];
    if (typeof state !== 'undefined' && state && Array.isArray(state.roster)) {
      for (const p of state.roster) {
        if (p.group && !seen.includes(p.group)) seen.push(p.group);
      }
      const idx = seen.indexOf(groupName);
      if (idx !== -1) return GROUP_PALETTE[idx % GROUP_PALETTE.length];
    }
    let hash = 0;
    for (const ch of String(groupName)) {
      hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
    }
    return GROUP_PALETTE[hash % GROUP_PALETTE.length];
  }

  // ===== テンプレート生成 =====
  function buildTemplate(name) {
    const desks = [];
    if (name === 'classroom15' || name === 'classroom20') {
      const rows = name === 'classroom20' ? 4 : 3;
      const cols = 5;
      desks.push(createDesk('board', 320, 20, { w: 440, h: 36, label: '黒板' }));
      desks.push(createDesk('podium', 470, 72, { w: 140, h: 46, label: '教卓' }));
      desks.push(createDesk('door', 986, 76, { w: 72, h: 34, label: '前入口' }));
      desks.push(createDesk('door', 986, 628, { w: 72, h: 34, label: '後入口' }));

      const cellW = rows === 4 ? 148 : 152;
      const cellH = rows === 4 ? 92 : 106;
      const gapX = rows === 4 ? 32 : 36;
      const gapY = rows === 4 ? 34 : 48;
      const totalW = cols * cellW + (cols - 1) * gapX;
      const startX = Math.round((STAGE_W - totalW) / 2) - 10;
      const startY = rows === 4 ? 156 : 176;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          desks.push(createDesk('single', startX + c * (cellW + gapX), startY + r * (cellH + gapY), {
            w: cellW,
            h: cellH,
            theme: 'wood',
            label: `${c + 1}-${r + 1}`,
          }));
        }
      }
      return { title: rows === 4 ? '教室（20席）座席表' : '小教室（15席）座席表', desks };
    }

    if (name === 'classroom24' || name === 'classroom30') {
      const rows = name === 'classroom30' ? 5 : 4;
      const cols = 6;
      desks.push(createDesk('board', 320, 20, { w: 440, h: 36, label: '黒板' }));
      desks.push(createDesk('podium', 470, 72, { w: 140, h: 46, label: '教卓' }));
      desks.push(createDesk('door', 980, 76, { w: 74, h: 34, label: '前入口' }));
      desks.push(createDesk('door', 980, 620, { w: 74, h: 34, label: '後入口' }));

      const cellW = 128;
      const cellH = rows === 5 ? 78 : 88;
      const gapX = 24;
      const gapY = rows === 5 ? 24 : 36;
      const totalW = cols * cellW + (cols - 1) * gapX;
      const startX = Math.round((STAGE_W - totalW) / 2) - 10;
      const startY = rows === 5 ? 150 : 170;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          desks.push(createDesk('single', startX + c * (cellW + gapX), startY + r * (cellH + gapY), {
            w: cellW,
            h: cellH,
            theme: 'wood',
            label: `${c + 1}-${r + 1}`,
          }));
        }
      }
      return { title: name === 'classroom30' ? '教室（30席）座席表' : '第1教室 座席表', desks };
    }

    if (name === 'classroom40' || name === 'classroom50') {
      const is50 = name === 'classroom50';
      const rows = 5;
      const cols = is50 ? 10 : 8;
      desks.push(createDesk('board', 320, 18, { w: 440, h: 34, label: '黒板' }));
      desks.push(createDesk('podium', 470, 62, { w: 140, h: 40, label: '教卓' }));
      desks.push(createDesk('door', 986, 20, { w: 72, h: 32, label: '前入口' }));
      desks.push(createDesk('door', 986, 666, { w: 72, h: 32, label: '後入口' }));

      const cellW = is50 ? 90 : 108;
      const cellH = 82;
      const gapX = is50 ? 10 : 12;
      const aisleExtra = is50 ? 20 : 28;
      const gapY = 20;
      const totalW = cols * cellW + (cols - 1) * gapX + aisleExtra;
      const startX = Math.round((STAGE_W - totalW) / 2);
      const startY = 128;
      const half = cols / 2;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const extra = c >= half ? aisleExtra : 0;
          desks.push(createDesk('single', startX + c * (cellW + gapX) + extra, startY + r * (cellH + gapY), {
            w: cellW,
            h: cellH,
            theme: 'wood',
            label: `${c + 1}-${r + 1}`,
          }));
        }
      }
      return { title: is50 ? '大教室（50席）座席表' : '大教室（40席）座席表', desks };
    }

    if (name === 'seminar40' || name === 'seminar50') {
      const is50 = name === 'seminar50';
      const perDesk = is50 ? 5 : 4;
      const rows = 5;
      desks.push(createDesk('board', 300, 18, { w: 480, h: 34, label: 'プロジェクター画面' }));
      desks.push(createDesk('podium', 460, 62, { w: 160, h: 40, label: '講師席' }));
      desks.push(createDesk('door', 986, 20, { w: 72, h: 32, label: '前入口' }));
      desks.push(createDesk('door', 986, 666, { w: 72, h: 32, label: '後入口' }));

      const tableW = is50 ? 476 : 468;
      const tableH = 82;
      const aisleGap = is50 ? 36 : 44;
      const totalW = tableW * 2 + aisleGap;
      const startX = Math.round((STAGE_W - totalW) / 2);
      const startY = 128;
      const gapY = 20;

      for (let r = 0; r < rows; r++) {
        const y = startY + r * (tableH + gapY);
        desks.push(createDesk('long4', startX, y, {
          w: tableW,
          h: tableH,
          seatCount: perDesk,
          theme: 'blue',
          label: `左 ${r + 1}列目`,
        }));
        desks.push(createDesk('long4', startX + tableW + aisleGap, y, {
          w: tableW,
          h: tableH,
          seatCount: perDesk,
          theme: 'blue',
          label: `右 ${r + 1}列目`,
        }));
      }
      return { title: is50 ? '大会議・セミナー長机（50席）座席表' : '大会議・セミナー長机（40席）座席表', desks };
    }

    if (name === 'conference') {
      desks.push(createDesk('board', 320, 24, { w: 440, h: 34, label: 'スクリーン' }));
      desks.push(createDesk('long4', 320, 120, { w: 440, h: 80, theme: 'blue', label: '奥 長机', seatSide: 'bottom' }));
      desks.push(createDesk('long4', 320, 500, { w: 440, h: 80, theme: 'blue', label: '手前 長机', seatSide: 'bottom' }));
      desks.push(createDesk('long4', 70, 310, { w: 400, h: 80, angle: 90, theme: 'blue', label: '左 長机', seatSide: 'bottom' }));
      desks.push(createDesk('long4', 610, 310, { w: 400, h: 80, angle: 90, theme: 'blue', label: '右 長机', seatSide: 'bottom' }));
      desks.push(createDesk('door', 960, 620, { w: 80, h: 34, label: '入口' }));
      return { title: '会議室A（ロの字型）座席表', desks };
    }

    if (name === 'seminar') {
      desks.push(createDesk('board', 300, 20, { w: 480, h: 36, label: 'プロジェクター画面' }));
      desks.push(createDesk('podium', 460, 74, { w: 160, h: 46, label: '講師席' }));
      desks.push(createDesk('door', 970, 620, { w: 76, h: 34, label: '入口' }));
      const rowY = [180, 340, 500];
      rowY.forEach((y, ri) => {
        desks.push(createDesk('long3', 130, y, { w: 360, h: 88, theme: 'blue', label: `左 ${ri + 1}列目` }));
        desks.push(createDesk('long3', 570, y, { w: 360, h: 88, theme: 'blue', label: `右 ${ri + 1}列目` }));
      });
      return { title: '研修セミナー（18席）座席表', desks };
    }

    if (name === 'island') {
      desks.push(createDesk('board', 340, 20, { w: 400, h: 32, label: 'ホワイトボード' }));
      desks.push(createDesk('door', 970, 620, { w: 76, h: 34, label: '入口' }));
      const coords = [
        { x: 140, y: 140, label: 'Aチーム島', theme: 'blue' },
        { x: 600, y: 140, label: 'Bチーム島', theme: 'green' },
        { x: 140, y: 400, label: 'Cチーム島', theme: 'wood' },
        { x: 600, y: 400, label: 'Dチーム島', theme: 'rose' },
      ];
      coords.forEach((c) => {
        desks.push(createDesk('long4', c.x, c.y, {
          w: 320,
          h: 156,
          theme: c.theme,
          label: c.label,
          seatSide: 'both',
        }));
      });
      return { title: 'オフィス島型（16席）座席表', desks };
    }

    return { title: '新規座席表', desks: [] };
  }

  function buildAutoLayout(rawCount, deskType) {
    const count = clamp(Math.round(Number(rawCount) || 1), 1, 120);
    const allowedTypes = ['single', 'pair', 'long3', 'long4', 'round4', 'round6'];
    const type = allowedTypes.includes(deskType) ? deskType : 'single';
    const def = DESK_DEFS[type];
    const perDesk = def.seats;
    const isRound = type === 'round4' || type === 'round6';
    const numDesks = Math.ceil(count / perDesk);

    const desks = [];
    desks.push(createDesk('board', 320, 18, { w: 440, h: 34, label: isRound ? 'スクリーン' : '黒板' }));
    desks.push(createDesk('podium', 470, 62, { w: 140, h: 40, label: isRound ? '講師席' : '教卓' }));
    desks.push(createDesk('door', 986, 20, { w: 72, h: 32, label: '前入口' }));
    desks.push(createDesk('door', 986, 666, { w: 72, h: 32, label: '後入口' }));

    const areaTop = 128;
    const areaBottom = 656;
    const areaW = 1004;
    const areaH = areaBottom - areaTop;

    // 机タイプごとの理想縦横比と最大サイズ
    const targetRatio = isRound ? 1.0 : (type === 'long4' ? 4.4 : type === 'long3' ? 3.3 : type === 'pair' ? 2.2 : 1.32);
    const seatExtraPad = isRound ? 58 : 0; // 円卓は周囲の座席チップ分を確保

    // 最適な列数・行数を選択
    let best = null;
    for (let cols = 1; cols <= numDesks; cols++) {
      const rows = Math.ceil(numDesks / cols);
      const aisleX = (!isRound && ((cols === 2 && perDesk >= 3) || (cols >= 4 && cols % 2 === 0 && perDesk <= 2))) ? 22 : 0;
      const gapX = cols >= 8 ? 10 : cols >= 5 ? 14 : 24;
      const gapY = rows >= 7 ? 10 : rows >= 5 ? 16 : 24;
      const slotW = (areaW - gapX * (cols - 1) - aisleX) / cols;
      const slotH = (areaH - gapY * (rows - 1)) / rows;
      if (slotW < 40 || slotH < 34) continue;

      let deskW;
      let deskH;
      if (isRound) {
        const d = Math.min(slotW - seatExtraPad, slotH - seatExtraPad, type === 'round6' ? 148 : 124);
        if (d < 52) continue;
        deskW = d;
        deskH = d;
      } else {
        deskH = Math.min(slotH, 108);
        deskW = deskH * targetRatio;
        if (deskW > slotW) {
          deskW = slotW;
          deskH = deskW / targetRatio;
        }
        // 席の高さが極端に細くならないよう少し縦に伸ばす
        const minH = Math.min(slotH, rows <= 5 ? 76 : 52);
        if (deskH < minH) deskH = minH;
        const maxDeskW = type === 'single' ? 156 : type === 'pair' ? 240 : type === 'long3' ? 370 : 480;
        deskW = Math.min(deskW, maxDeskW);
      }

      const emptyPenalty = (cols * rows - numDesks) * 0.04;
      const seatAreaScore = ((deskW / perDesk) * deskH) * (1 - Math.min(0.3, emptyPenalty));
      if (!best || seatAreaScore > best.score) {
        best = { cols, rows, gapX, gapY, aisleX, deskW: Math.floor(deskW), deskH: Math.floor(deskH), score: seatAreaScore };
      }
    }

    if (!best) {
      const cols = Math.ceil(Math.sqrt(numDesks * 1.4));
      const rows = Math.ceil(numDesks / cols);
      best = {
        cols,
        rows,
        gapX: 8,
        gapY: 8,
        aisleX: 0,
        deskW: Math.max(48, Math.floor((areaW - 8 * (cols - 1)) / cols) - seatExtraPad),
        deskH: Math.max(42, Math.floor((areaH - 8 * (rows - 1)) / rows) - seatExtraPad),
      };
    }

    const cellStepW = best.deskW + seatExtraPad;
    const cellStepH = best.deskH + seatExtraPad;
    const totalW = best.cols * cellStepW + (best.cols - 1) * best.gapX + best.aisleX;
    const totalH = best.rows * cellStepH + (best.rows - 1) * best.gapY;
    const startX = Math.round((STAGE_W - totalW) / 2);
    const startY = Math.round(areaTop + (areaH - totalH) / 2);
    const halfCol = Math.floor(best.cols / 2);

    let remaining = count;
    let idx = 0;
    for (let r = 0; r < best.rows && remaining > 0; r++) {
      const inThisRow = Math.min(best.cols, numDesks - r * best.cols);
      const rowHasAisle = best.aisleX > 0 && inThisRow === best.cols;
      const rowExtraOffset = inThisRow < best.cols
        ? Math.round((totalW - (inThisRow * cellStepW + (inThisRow - 1) * best.gapX)) / 2)
        : 0;
      for (let c = 0; c < inThisRow && remaining > 0; c++) {
        const aisleOffset = rowHasAisle && c >= halfCol ? best.aisleX : 0;
        const x = startX + rowExtraOffset + c * (cellStepW + best.gapX) + aisleOffset + Math.round(seatExtraPad / 2);
        const y = startY + r * (cellStepH + best.gapY) + Math.round(seatExtraPad / 2);
        const seatCount = Math.min(perDesk, remaining);
        remaining -= seatCount;
        idx++;
        const lbl = type === 'single'
          ? `${c + 1}-${r + 1}`
          : isRound
            ? `卓${idx}`
            : `${r + 1}列-${c + 1}`;
        desks.push(createDesk(type, x, y, {
          w: best.deskW,
          h: best.deskH,
          seatCount,
          theme: def.theme,
          seatSide: isRound ? 'round' : 'bottom',
          label: lbl,
        }));
      }
    }

    const typeShort = {
      single: '教室机',
      pair: 'ペア机',
      long3: '長机3人',
      long4: '長机4人',
      round4: '円卓4人',
      round6: '円卓6人',
    }[type];
    return { title: `${typeShort}（${count}席）座席表`, desks, count, typeShort };
  }

  function createInitialState() {
    const tpl = buildTemplate('classroom24');
    const roster = SAMPLE_ROSTER_18.map((p) => ({
      id: uid('p'),
      name: p.name,
      kana: p.kana,
      group: p.group,
      note: p.note,
    }));
    const state = {
      title: tpl.title,
      subtitle: '2026年12月 研修・授業用（サンプル）',
      desks: tpl.desks,
      roster,
      options: {
        showGrid: true,
        snapGrid: true,
        showSeatNo: true,
        colorByGroup: true,
        showAlignGuides: true,
        snapAlignGuides: true,
        showRoomMeasure: false,
      },
      room: { widthM: 9, depthM: 6, layoutScale: 100 },
      pdfOptions: {
        paperSize: 'A4',
        orientation: 'landscape',
        includeList: true,
        showSeatNo: true,
        showLocks: true,
        showGroupColor: true,
        showLegend: true,
        showRoomMeasure: false,
        colorMode: 'color',
      },
    };
    // 初期デモ配置: 先頭18名を順に配置し、2席を固定席にして特徴を分かりやすく表示
    const seats = getOrderedSeats(state);
    roster.forEach((p, idx) => {
      if (seats[idx]) {
        seats[idx].seat.personId = p.id;
      }
    });
    if (seats[2]) seats[2].seat.locked = true;
    if (seats[17]) seats[17].seat.locked = true;
    return state;
  }

  // ===== 座席順序・マップ =====
  function getOrderedSeats(st) {
    const list = [];
    const desksWithSeats = st.desks
      .filter((d) => !isFixtureType(d.type) && Array.isArray(d.seats) && d.seats.length > 0)
      .slice()
      .sort((a, b) => {
        const ay = Math.round(a.y / 30);
        const by = Math.round(b.y / 30);
        if (ay !== by) return ay - by;
        return a.x - b.x;
      });
    let no = 1;
    for (const desk of desksWithSeats) {
      for (let i = 0; i < desk.seats.length; i++) {
        list.push({
          seatNo: no++,
          desk,
          seat: desk.seats[i],
          seatIndex: i,
        });
      }
    }
    return list;
  }

  function getSeatMetaMap(st) {
    const map = new Map();
    for (const info of getOrderedSeats(st)) {
      map.set(info.seat.id, info);
    }
    return map;
  }

  function findSeatById(seatId) {
    for (const d of state.desks) {
      if (!d.seats) continue;
      const idx = d.seats.findIndex((s) => s.id === seatId);
      if (idx !== -1) return { desk: d, seat: d.seats[idx], index: idx };
    }
    return null;
  }

  function findSeatOfPerson(personId) {
    for (const d of state.desks) {
      if (!d.seats) continue;
      for (const s of d.seats) {
        if (s.personId === personId) return { desk: d, seat: s };
      }
    }
    return null;
  }

  // ===== アプリ状態 =====
  let state = loadState() || createInitialState();
  let history = [clone(state)];
  let historyIndex = 0;
  let saveTimer = null;

  let ui = {
    mode: 'select', // select | draw | assign | swap
    drawType: 'single',
    selectedDeskId: null,
    selectedSeatId: null,
    selectedPersonId: null, // クリック割当用
    swapSourceSeatId: null,
    rosterFilter: 'all',
    rosterSearch: '',
    zoom: 1,
    circleGuideVisible: false,
    pendingImportRows: null,
    draggingPersonId: null,
    draggingFromSeatId: null,
  };

  // DOM 参照
  const $ = (id) => document.getElementById(id);
  const el = {
    saveStatus: $('saveStatus'),
    chartTitle: $('chartTitle'),
    chartSubtitle: $('chartSubtitle'),
    btnUndo: $('btnUndo'),
    btnRedo: $('btnRedo'),
    workbench: $('workbench'),
    canvasViewport: $('canvasViewport'),
    canvasScaleWrap: $('canvasScaleWrap'),
    canvasStage: $('canvasStage'),
    drawPreview: $('drawPreview'),
    modeHint: $('modeHint'),
    contextBanner: $('contextBanner'),
    contextBannerText: $('contextBannerText'),
    btnContextCancel: $('btnContextCancel'),
    zoomLabel: $('zoomLabel'),
    statDesks: $('statDesks'),
    statSeats: $('statSeats'),
    statAssigned: $('statAssigned'),
    statLocked: $('statLocked'),
    deskInspectorEmpty: $('deskInspectorEmpty'),
    deskInspectorForm: $('deskInspectorForm'),
    inspLabel: $('inspLabel'),
    inspSeats: $('inspSeats'),
    inspSide: $('inspSide'),
    inspSeatCountWrap: $('inspSeatCountWrap'),
    inspW: $('inspW'),
    inspH: $('inspH'),
    inspColors: $('inspColors'),
    btnDeskLock: $('btnDeskLock'),
    seatBar: $('seatBar'),
    seatBarCode: $('seatBarCode'),
    seatBarPerson: $('seatBarPerson'),
    btnSeatRotateLeft: $('btnSeatRotateLeft'),
    seatBarAngle: $('seatBarAngle'),
    btnSeatRotateRight: $('btnSeatRotateRight'),
    seatBarScale: $('seatBarScale'),
    seatBarScaleLabel: $('seatBarScaleLabel'),
    seatBarSelect: $('seatBarSelect'),
    btnSeatLockToggle: $('btnSeatLockToggle'),
    seatLockLabel: $('seatLockLabel'),
    optShowGrid: $('optShowGrid'),
    optSnapGrid: $('optSnapGrid'),
    optShowSeatNo: $('optShowSeatNo'),
    optColorByGroup: $('optColorByGroup'),
    optShowAlignGuides: $('optShowAlignGuides'),
    optSnapAlignGuides: $('optSnapAlignGuides'),
    optShowRoomMeasure: $('optShowRoomMeasure'),
    roomMeasureOverlay: $('roomMeasureOverlay'),
    alignmentGuides: $('alignmentGuides'),
    circleGuideOverlay: $('circleGuideOverlay'),
    circleDeskType: $('circleDeskType'),
    circleDeskCount: $('circleDeskCount'),
    circleDiameter: $('circleDiameter'),
    circleDiameterLabel: $('circleDiameterLabel'),
    btnCircleGuide: $('btnCircleGuide'),
    btnCircleArrange: $('btnCircleArrange'),
    roomWidthM: $('roomWidthM'),
    roomDepthM: $('roomDepthM'),
    btnApplyRoomDimensions: $('btnApplyRoomDimensions'),
    roomSpacingScale: $('roomSpacingScale'),
    roomSpacingLabel: $('roomSpacingLabel'),
    pdfColorMode: $('pdfColorMode'),
    pdfShowRoomMeasure: $('pdfShowRoomMeasure'),
    pdfPreviewImage: $('pdfPreviewImage'),
    pdfPreviewStatus: $('pdfPreviewStatus'),
    pdfPreviewModeLabel: $('pdfPreviewModeLabel'),
    rosterCount: $('rosterCount'),
    rosterList: $('rosterList'),
    rosterSearch: $('rosterSearch'),
    cntAll: $('cntAll'),
    cntUnassigned: $('cntUnassigned'),
    cntAssigned: $('cntAssigned'),
    confirmBar: $('confirmBar'),
    confirmBarText: $('confirmBarText'),
    confirmBarOk: $('confirmBarOk'),
    confirmBarCancel: $('confirmBarCancel'),
    toast: $('toast'),
  };

  // ===== 永続化・履歴 =====
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.desks) || !Array.isArray(parsed.roster)) return null;
      parsed.desks.forEach((desk) => {
        if (Array.isArray(desk.seats)) desk.seats = desk.seats.map(normalizeSeatTransform);
      });
      if (!parsed.options) parsed.options = { showGrid: true, snapGrid: true, showSeatNo: true, colorByGroup: true };
      parsed.options = Object.assign({ showGrid: true, snapGrid: true, showSeatNo: true, colorByGroup: true, showAlignGuides: true, snapAlignGuides: true, showRoomMeasure: false }, parsed.options);
      if (!parsed.room) parsed.room = { widthM: 9, depthM: 6, layoutScale: 100 };
      parsed.room = Object.assign({ widthM: 9, depthM: 6, layoutScale: 100 }, parsed.room);
      if (!parsed.pdfOptions) {
        parsed.pdfOptions = {
          paperSize: 'A4',
          orientation: 'landscape',
          includeList: true,
          showSeatNo: true,
          showLocks: true,
          showGroupColor: true,
          showLegend: true,
          showRoomMeasure: false,
          colorMode: 'color',
        };
      }
      parsed.pdfOptions = Object.assign({ paperSize: 'A4', orientation: 'landscape', includeList: true, showSeatNo: true, showLocks: true, showGroupColor: true, showLegend: true, showRoomMeasure: false, colorMode: 'color' }, parsed.pdfOptions);
      return parsed;
    } catch (_) {
      return null;
    }
  }

  function scheduleSave() {
    el.saveStatus.textContent = '保存中…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        const now = new Date();
        el.saveStatus.textContent = `保存済み ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      } catch (_) {
        el.saveStatus.textContent = '保存容量超過';
      }
    }, 300);
  }

  function pushHistory() {
    const snapStr = JSON.stringify(state);
    if (history[historyIndex] && JSON.stringify(history[historyIndex]) === snapStr) return;
    history = history.slice(0, historyIndex + 1);
    history.push(JSON.parse(snapStr));
    if (history.length > MAX_HISTORY) history.shift();
    historyIndex = history.length - 1;
    updateUndoButtons();
    scheduleSave();
  }

  function undo() {
    if (historyIndex <= 0) return;
    historyIndex--;
    state = clone(history[historyIndex]);
    ui.selectedDeskId = null;
    ui.selectedSeatId = null;
    ui.swapSourceSeatId = null;
    syncInputsFromState();
    renderAll();
    updateUndoButtons();
    scheduleSave();
    showToast('元に戻しました');
  }

  function redo() {
    if (historyIndex >= history.length - 1) return;
    historyIndex++;
    state = clone(history[historyIndex]);
    ui.selectedDeskId = null;
    ui.selectedSeatId = null;
    ui.swapSourceSeatId = null;
    syncInputsFromState();
    renderAll();
    updateUndoButtons();
    scheduleSave();
    showToast('やり直しました');
  }

  function updateUndoButtons() {
    el.btnUndo.disabled = historyIndex <= 0;
    el.btnRedo.disabled = historyIndex >= history.length - 1;
  }

  // ===== トースト・インライン確認 =====
  let toastTimer = null;
  function showToast(msg, isError = false) {
    el.toast.textContent = msg;
    el.toast.style.background = isError ? '#b91c1c' : '#0f172a';
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.hidden = true;
    }, 2800);
  }

  let confirmCallback = null;
  function askConfirm(text, onOk) {
    el.confirmBarText.textContent = text;
    confirmCallback = onOk;
    el.confirmBar.hidden = false;
  }
  el.confirmBarOk.addEventListener('click', () => {
    const fn = confirmCallback;
    confirmCallback = null;
    el.confirmBar.hidden = true;
    if (fn) fn();
  });
  el.confirmBarCancel.addEventListener('click', () => {
    confirmCallback = null;
    el.confirmBar.hidden = true;
  });

  // ===== モーダル =====
  function openModal(id) {
    const m = $(id);
    if (m) m.hidden = false;
  }
  function closeModal(id) {
    const m = $(id);
    if (m) m.hidden = true;
  }
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });
  document.querySelectorAll('.modal-backdrop').forEach((bd) => {
    bd.addEventListener('click', (e) => {
      if (e.target === bd) bd.hidden = true;
    });
  });

  // ===== 描画 =====
  function syncInputsFromState() {
    el.chartTitle.value = state.title || '';
    el.chartSubtitle.value = state.subtitle || '';
    el.optShowGrid.checked = Boolean(state.options.showGrid);
    el.optSnapGrid.checked = Boolean(state.options.snapGrid);
    el.optShowSeatNo.checked = Boolean(state.options.showSeatNo);
    el.optColorByGroup.checked = Boolean(state.options.colorByGroup);
    el.optShowAlignGuides.checked = state.options.showAlignGuides !== false;
    el.optSnapAlignGuides.checked = state.options.snapAlignGuides !== false;
    el.optShowRoomMeasure.checked = Boolean(state.options.showRoomMeasure);
    el.canvasStage.classList.toggle('show-grid', Boolean(state.options.showGrid));
    el.roomWidthM.value = Number(state.room.widthM || 9);
    el.roomDepthM.value = Number(state.room.depthM || 6);
    el.roomSpacingScale.value = Number(state.room.layoutScale || 100);
    updateRoomSpacingLabel();
    updateCircleControls();

    const po = state.pdfOptions || {};
    $('pdfPaperSize').value = po.paperSize || 'A4';
    $('pdfOrientation').value = po.orientation || 'landscape';
    $('pdfIncludeList').checked = po.includeList !== false;
    $('pdfShowSeatNo').checked = po.showSeatNo !== false;
    $('pdfShowLocks').checked = po.showLocks !== false;
    $('pdfShowGroupColor').checked = po.showGroupColor !== false;
    $('pdfShowLegend').checked = po.showLegend !== false;
    el.pdfColorMode.value = po.colorMode || 'color';
    el.pdfShowRoomMeasure.checked = Boolean(po.showRoomMeasure);
  }

  function applyZoom(z) {
    ui.zoom = clamp(z, 0.35, 1.8);
    el.canvasStage.style.transform = `scale(${ui.zoom})`;
    el.canvasScaleWrap.style.width = `${Math.round(STAGE_W * ui.zoom)}px`;
    el.canvasScaleWrap.style.height = `${Math.round(STAGE_H * ui.zoom)}px`;
    el.zoomLabel.textContent = `${Math.round(ui.zoom * 100)}%`;
  }

  function fitZoom() {
    const vp = el.canvasViewport;
    const availW = Math.max(240, vp.clientWidth - 36);
    const availH = Math.max(200, vp.clientHeight - 36);
    const fit = Math.min(availW / STAGE_W, availH / STAGE_H, 1.15);
    applyZoom(Math.round(fit * 20) / 20);
  }

  function getRoomGeometry(room = state.room) {
    const widthM = clamp(Number(room && room.widthM) || 9, 2, 40);
    const depthM = clamp(Number(room && room.depthM) || 6, 2, 40);
    const pxPerM = Math.min(STAGE_W / widthM, STAGE_H / depthM);
    const widthPx = widthM * pxPerM;
    const depthPx = depthM * pxPerM;
    return { widthM, depthM, pxPerM, x: (STAGE_W - widthPx) / 2, y: (STAGE_H - depthPx) / 2, widthPx, depthPx };
  }

  function getRotatedSize(width, height, angle = 0) {
    const rad = (Number(angle || 0) * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    return { width: width * cos + height * sin, height: width * sin + height * cos };
  }

  function getDeskVisualBounds(desk, left = desk.x, top = desk.y) {
    const centerX = left + desk.w / 2;
    const centerY = top + desk.h / 2;
    const size = getRotatedSize(desk.w, desk.h, desk.angle);
    return {
      left: centerX - size.width / 2,
      top: centerY - size.height / 2,
      width: size.width,
      height: size.height,
      offsetX: (desk.w - size.width) / 2,
      offsetY: (desk.h - size.height) / 2,
    };
  }

  function svgNode(name, attrs = {}, text = '') {
    const node = document.createElementNS('http://www.w3.org/2000/svg', name);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
    if (text) node.textContent = text;
    return node;
  }

  function renderRoomMeasure() {
    const svg = el.roomMeasureOverlay;
    svg.replaceChildren();
    const hidden = !state.options.showRoomMeasure;
    svg.toggleAttribute('hidden', hidden);
    if (hidden) return;
    const g = getRoomGeometry();
    const edge = svgNode('rect', { x: g.x, y: g.y, width: g.widthPx, height: g.depthPx, fill: 'rgba(248,250,252,.22)', stroke: '#64748b', 'stroke-width': 2, 'stroke-dasharray': '8 5' });
    svg.appendChild(edge);
    const majorEvery = Math.max(1, Math.ceil(Math.max(g.widthM, g.depthM) / 12));
    for (let m = 1; m < g.widthM; m++) {
      const x = g.x + m * g.pxPerM;
      const major = m % majorEvery === 0;
      svg.appendChild(svgNode('line', { x1: x, y1: g.y, x2: x, y2: g.y + g.depthPx, stroke: major ? '#94a3b8' : '#cbd5e1', 'stroke-width': major ? 1.3 : 0.7, 'stroke-opacity': major ? 0.58 : 0.38 }));
      if (major) svg.appendChild(svgNode('text', { x: x + 4, y: g.y + 15, fill: '#475569', 'font-size': 12, 'font-family': 'sans-serif' }, `${m}m`));
    }
    for (let m = 1; m < g.depthM; m++) {
      const y = g.y + m * g.pxPerM;
      const major = m % majorEvery === 0;
      svg.appendChild(svgNode('line', { x1: g.x, y1: y, x2: g.x + g.widthPx, y2: y, stroke: major ? '#94a3b8' : '#cbd5e1', 'stroke-width': major ? 1.3 : 0.7, 'stroke-opacity': major ? 0.58 : 0.38 }));
      if (major) svg.appendChild(svgNode('text', { x: g.x + 4, y: y - 4, fill: '#475569', 'font-size': 12, 'font-family': 'sans-serif' }, `${m}m`));
    }
    svg.appendChild(svgNode('text', { x: g.x + g.widthPx - 6, y: g.y + g.depthPx - 7, fill: '#334155', 'font-size': 13, 'font-weight': 700, 'text-anchor': 'end', 'font-family': 'sans-serif' }, `${g.widthM}m × ${g.depthM}m`));
  }

  function renderCircleGuide() {
    const svg = el.circleGuideOverlay;
    svg.replaceChildren();
    const hidden = !ui.circleGuideVisible;
    svg.toggleAttribute('hidden', hidden);
    if (hidden) return;
    const count = clamp(parseInt(el.circleDeskCount.value, 10) || 8, 3, 16);
    const diameter = clamp(parseInt(el.circleDiameter.value, 10) || 420, 260, 560);
    const cx = STAGE_W / 2;
    const cy = STAGE_H / 2;
    const radius = diameter / 2;
    svg.appendChild(svgNode('circle', { cx, cy, r: radius, fill: 'rgba(14,165,233,.035)', stroke: '#0284c7', 'stroke-width': 2, 'stroke-dasharray': '9 6' }));
    svg.appendChild(svgNode('circle', { cx, cy, r: 4, fill: '#0369a1' }));
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count - Math.PI / 2;
      const x = cx + Math.cos(angle) * radius;
      const y = cy + Math.sin(angle) * radius;
      svg.appendChild(svgNode('line', { x1: cx, y1: cy, x2: x, y2: y, stroke: '#0ea5e9', 'stroke-width': 1.2, 'stroke-dasharray': '4 5', 'stroke-opacity': 0.75 }));
      svg.appendChild(svgNode('circle', { cx: x, cy: y, r: 17, fill: 'rgba(255,255,255,.86)', stroke: '#0369a1', 'stroke-width': 2 }));
      svg.appendChild(svgNode('text', { x, y: y + 4, fill: '#075985', 'font-size': 12, 'font-weight': 700, 'text-anchor': 'middle', 'font-family': 'sans-serif' }, String(i + 1)));
    }
  }

  function updateCircleControls() {
    el.circleDiameterLabel.textContent = `${el.circleDiameter.value}px`;
    el.btnCircleGuide.textContent = ui.circleGuideVisible ? '分割ガイドを隠す' : '分割ガイドを表示';
    el.btnCircleGuide.setAttribute('aria-pressed', String(ui.circleGuideVisible));
  }

  function updateRoomSpacingLabel() {
    const value = Number(el.roomSpacingScale.value || 100);
    const mood = value < 90 ? '狭め' : value < 100 ? 'やや狭め' : value === 100 ? '標準' : value > 120 ? '広め' : 'やや広め';
    el.roomSpacingLabel.textContent = `${mood} ${value}%`;
  }

  function updateContextBanner() {
    if (ui.mode === 'draw') {
      const def = DESK_DEFS[ui.drawType] || DESK_DEFS.single;
      el.contextBannerText.textContent = `描画モード: キャンバスをドラッグして「${def.name}」を描いてください`;
      el.contextBanner.hidden = false;
      return;
    }
    if (ui.selectedPersonId) {
      const p = state.roster.find((x) => x.id === ui.selectedPersonId);
      if (p) {
        el.contextBannerText.textContent = `「${p.name}」を配置する席をクリックしてください`;
        el.contextBanner.hidden = false;
        return;
      }
    }
    if (ui.mode === 'swap') {
      if (ui.swapSourceSeatId) {
        const meta = getSeatMetaMap(state).get(ui.swapSourceSeatId);
        el.contextBannerText.textContent = `入替モード: 席「${meta ? meta.seatNo : ''}」と入れ替える先の席をクリックしてください`;
      } else {
        el.contextBannerText.textContent = '入替モード: 入れ替えたい1つ目の席をクリックしてください';
      }
      el.contextBanner.hidden = false;
      return;
    }
    el.contextBanner.hidden = true;
  }

  function renderAll() {
    renderCanvas();
    renderRoster();
    renderInspector();
    renderSeatBar();
    renderStats();
    updateContextBanner();
    el.canvasStage.classList.toggle('mode-draw', ui.mode === 'draw');
  }

  function renderStats() {
    const desksCount = state.desks.filter((d) => !isFixtureType(d.type)).length;
    const seatMeta = getSeatMetaMap(state);
    const peopleIds = new Set(state.roster.map((p) => p.id));
    let assigned = 0;
    let locked = 0;
    for (const [, info] of seatMeta.entries()) {
      if (info.seat.personId && peopleIds.has(info.seat.personId)) assigned++;
      if (info.seat.locked) locked++;
    }
    el.statDesks.textContent = desksCount;
    el.statSeats.textContent = seatMeta.size;
    el.statAssigned.textContent = assigned;
    el.statLocked.textContent = locked;
  }

  function renderCanvas() {
    // 既存の机ノードを削除（drawPreviewは残す）
    Array.from(el.canvasStage.querySelectorAll('.desk-obj')).forEach((n) => n.remove());
    renderRoomMeasure();
    renderCircleGuide();

    const peopleMap = new Map(state.roster.map((p) => [p.id, p]));
    const seatMetaMap = getSeatMetaMap(state);

    // ゾーンを背面、通常机を前面に並べる
    const ordered = [...state.desks].sort((a, b) => (a.type === 'zone' ? 0 : 1) - (b.type === 'zone' ? 0 : 1));

    for (const desk of ordered) {
      const node = document.createElement('div');
      node.className = `desk-obj desk-type-${desk.type}`;
      node.dataset.deskId = desk.id;
      node.style.left = `${desk.x}px`;
      node.style.top = `${desk.y}px`;
      node.style.width = `${desk.w}px`;
      node.style.height = `${desk.h}px`;
      node.style.transform = desk.angle ? `rotate(${desk.angle}deg)` : '';

      const isFixture = isFixtureType(desk.type);
      if (isFixture) {
        node.classList.add(`desk-fixture-${desk.type}`);
        const lbl = document.createElement('div');
        lbl.className = 'desk-fixture-label';
        lbl.textContent = desk.label || getDeskTypeName(desk.type);
        node.appendChild(lbl);
      } else {
        node.classList.add(`desk-theme-${desk.theme || 'wood'}`);
        const seatCount = (desk.seats && desk.seats.length) || 1;
        const isRoundDesk = desk.type === 'round4' || desk.type === 'round6';
        if (!isRoundDesk && (desk.h < 68 || desk.w / seatCount < 74)) {
          node.classList.add('is-compact');
        }
        if (desk.label) {
          const lbl = document.createElement('div');
          lbl.className = 'desk-label';
          lbl.textContent = desk.label;
          if (desk.type === 'round4' || desk.type === 'round6') {
            lbl.style.top = '50%';
            lbl.style.transform = 'translateY(-50%)';
          }
          node.appendChild(lbl);
        }

        const seatsWrap = document.createElement('div');
        const isRound = desk.type === 'round4' || desk.type === 'round6';
        seatsWrap.className = 'desk-seats';
        if (desk.label && !isRound) seatsWrap.classList.add('has-label');

        const seats = desk.seats || [];
        if (isRound) {
          seatsWrap.classList.add('is-round');
        } else if (desk.seatSide === 'both' && seats.length >= 2) {
          seatsWrap.classList.add('is-grid');
          const topCount = Math.ceil(seats.length / 2);
          seatsWrap.style.gridTemplateColumns = `repeat(${topCount}, minmax(0, 1fr))`;
          seatsWrap.style.gridTemplateRows = 'repeat(2, minmax(0, 1fr))';
        }

        seats.forEach((seat, idx) => {
          const slot = document.createElement('div');
          slot.className = 'seat-slot';
          slot.dataset.seatId = seat.id;
          slot.dataset.deskId = desk.id;

          if (isRound) {
            const n = seats.length;
            const theta = (Math.PI * 2 * idx) / n - Math.PI / 2;
            const rx = desk.w / 2 + 6;
            const ry = desk.h / 2 + 6;
            slot.style.left = `${desk.w / 2 + Math.cos(theta) * rx}px`;
            slot.style.top = `${desk.h / 2 + Math.sin(theta) * ry}px`;
          }
          const seatTransform = normalizeSeatTransform(seat);
          slot.style.transform = `${isRound ? 'translate(-50%, -50%) ' : ''}rotate(${seatTransform.angle}deg) scale(${seatTransform.scale / 100})`;

          const person = seat.personId ? peopleMap.get(seat.personId) : null;
          const meta = seatMetaMap.get(seat.id);

          if (seat.id === ui.selectedSeatId) slot.classList.add('is-selected');
          if (seat.id === ui.swapSourceSeatId) slot.classList.add('is-swap-source');
          if (seat.locked) slot.classList.add('is-locked');
          if (ui.selectedPersonId && !seat.locked) slot.classList.add('is-assign-ready');

          if (state.options.colorByGroup && person && person.group) {
            const gc = getGroupColor(person.group);
            slot.style.background = gc.bg;
            if (!seat.locked) slot.style.borderColor = gc.border;
          }

          if (person) {
            slot.draggable = !seat.locked;
            slot.title = `${person.name}${person.group ? '（' + person.group + '）' : ''}${seat.locked ? ' [固定]' : ''}`;
          }

          if (state.options.showSeatNo && meta) {
            const noEl = document.createElement('span');
            noEl.className = 'seat-no';
            noEl.textContent = String(meta.seatNo);
            slot.appendChild(noEl);
          }

          if (seat.locked) {
            const lockEl = document.createElement('span');
            lockEl.className = 'seat-lock-badge';
            lockEl.innerHTML = '<svg><use href="#i-lock"/></svg>';
            slot.appendChild(lockEl);
          }

          if (person) {
            const nameEl = document.createElement('div');
            nameEl.className = 'seat-name';
            nameEl.textContent = person.name;
            slot.appendChild(nameEl);
            if (person.group) {
              const gEl = document.createElement('div');
              gEl.className = 'seat-group-tag';
              gEl.textContent = person.group;
              slot.appendChild(gEl);
            }
          } else {
            const emptyEl = document.createElement('div');
            emptyEl.className = 'seat-empty-text';
            emptyEl.textContent = '空席';
            slot.appendChild(emptyEl);
          }

          bindSeatEvents(slot, desk, seat);
          seatsWrap.appendChild(slot);
        });

        node.appendChild(seatsWrap);
      }

      if (desk.id === ui.selectedDeskId) {
        node.classList.add('is-selected');
        const handle = document.createElement('div');
        handle.className = 'desk-resize-handle';
        handle.title = 'ドラッグしてサイズ変更';
        handle.addEventListener('pointerdown', (e) => startResizeDesk(e, desk));
        node.appendChild(handle);
      }

      node.addEventListener('pointerdown', (e) => onDeskPointerDown(e, desk));
      el.canvasStage.insertBefore(node, el.drawPreview);
    }
  }

  function renderInspector() {
    const desk = state.desks.find((d) => d.id === ui.selectedDeskId);
    if (!desk) {
      el.deskInspectorEmpty.hidden = false;
      el.deskInspectorForm.hidden = true;
      return;
    }
    el.deskInspectorEmpty.hidden = true;
    el.deskInspectorForm.hidden = false;

    const isFixture = isFixtureType(desk.type);
    el.inspLabel.value = desk.label || '';
    el.inspW.value = desk.w;
    el.inspH.value = desk.h;
    el.inspSeatCountWrap.hidden = isFixture;
    if (!isFixture) {
      el.inspSeats.value = desk.seats.length;
      el.inspSide.value = desk.seatSide === 'round' ? 'bottom' : (desk.seatSide || 'bottom');
      el.inspSide.disabled = desk.type === 'round4' || desk.type === 'round6';
      const allLocked = desk.seats.length > 0 && desk.seats.every((s) => s.locked);
      el.btnDeskLock.querySelector('span').textContent = allLocked ? '固定解除' : '机ごと固定';
      el.btnDeskLock.disabled = false;
    } else {
      el.btnDeskLock.disabled = true;
    }

    el.inspColors.querySelectorAll('.swatch').forEach((sw) => {
      sw.classList.toggle('is-active', sw.dataset.theme === (desk.theme || 'wood'));
    });
  }

  function renderSeatBar() {
    if (!ui.selectedSeatId) {
      el.seatBar.hidden = true;
      return;
    }
    const found = findSeatById(ui.selectedSeatId);
    if (!found) {
      el.seatBar.hidden = true;
      return;
    }
    const meta = getSeatMetaMap(state).get(ui.selectedSeatId);
    const person = found.seat.personId ? state.roster.find((p) => p.id === found.seat.personId) : null;

    el.seatBar.hidden = false;
    el.seatBarCode.textContent = meta ? `席 ${meta.seatNo}` : '席';
    el.seatBarPerson.textContent = person
      ? `${person.name}${person.group ? '（' + person.group + '）' : ''}${found.seat.locked ? ' 🔒' : ''}`
      : `空席${found.seat.locked ? ' 🔒' : ''}`;
    el.seatLockLabel.textContent = found.seat.locked ? '固定解除' : '固定';
    const seatTransform = normalizeSeatTransform(found.seat);
    el.seatBarAngle.textContent = `${seatTransform.angle}°`;
    el.seatBarScale.value = String(seatTransform.scale);
    el.seatBarScaleLabel.textContent = `${seatTransform.scale}%`;

    // 割当プルダウン
    const assignedMap = new Map();
    getOrderedSeats(state).forEach((info) => {
      if (info.seat.personId) assignedMap.set(info.seat.personId, info.seatNo);
    });
    el.seatBarSelect.innerHTML = '<option value="">（空席にする）</option>';
    state.roster.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.id;
      const seatNo = assignedMap.get(p.id);
      opt.textContent = seatNo ? `${p.name} [現:席${seatNo}]` : `${p.name} [未配置]`;
      if (p.id === found.seat.personId) opt.selected = true;
      el.seatBarSelect.appendChild(opt);
    });
    el.seatBarSelect.disabled = found.seat.locked;
  }

  function renderRoster() {
    const seatMetaMap = new Map();
    getOrderedSeats(state).forEach((info) => {
      if (info.seat.personId) seatMetaMap.set(info.seat.personId, info);
    });

    const total = state.roster.length;
    const assignedCnt = state.roster.filter((p) => seatMetaMap.has(p.id)).length;
    const unassignedCnt = total - assignedCnt;

    el.rosterCount.textContent = String(total);
    el.cntAll.textContent = String(total);
    el.cntAssigned.textContent = String(assignedCnt);
    el.cntUnassigned.textContent = String(unassignedCnt);

    const q = ui.rosterSearch.trim().toLowerCase();
    const filtered = state.roster.filter((p) => {
      const isAssigned = seatMetaMap.has(p.id);
      if (ui.rosterFilter === 'assigned' && !isAssigned) return false;
      if (ui.rosterFilter === 'unassigned' && isAssigned) return false;
      if (!q) return true;
      return `${p.name} ${p.kana || ''} ${p.group || ''} ${p.note || ''}`.toLowerCase().includes(q);
    });

    el.rosterList.innerHTML = '';
    if (filtered.length === 0) {
      const li = document.createElement('li');
      li.className = 'roster-empty';
      li.textContent = state.roster.length === 0 ? '名簿がまだありません。CSV/Excel または個別追加してください。' : '条件に一致するメンバーがいません。';
      el.rosterList.appendChild(li);
      return;
    }

    for (const p of filtered) {
      const info = seatMetaMap.get(p.id);
      const gc = getGroupColor(p.group);
      const li = document.createElement('li');
      li.className = 'roster-item';
      if (p.id === ui.selectedPersonId) li.classList.add('is-selected');
      li.draggable = true;

      const dot = document.createElement('span');
      dot.className = 'roster-dot';
      dot.style.background = p.group ? gc.dot : '#cbd5e1';

      const body = document.createElement('div');
      body.className = 'roster-info';
      const nameEl = document.createElement('div');
      nameEl.className = 'roster-name';
      nameEl.textContent = p.name;
      const metaEl = document.createElement('div');
      metaEl.className = 'roster-meta';
      metaEl.textContent = [p.group, p.note].filter(Boolean).join(' ・ ') || (p.kana || 'グループなし');
      body.appendChild(nameEl);
      body.appendChild(metaEl);

      const badge = document.createElement('span');
      badge.className = 'roster-seat-badge';
      if (info) {
        badge.textContent = `席${info.seatNo}${info.seat.locked ? ' 🔒' : ''}`;
        if (info.seat.locked) badge.classList.add('is-locked');
      } else {
        badge.textContent = '未配置';
        badge.classList.add('is-unassigned');
      }

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'roster-edit-btn';
      editBtn.title = '編集';
      editBtn.innerHTML = '<svg><use href="#i-edit"/></svg>';
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openEditPersonModal(p.id);
      });

      li.addEventListener('click', () => {
        if (ui.selectedPersonId === p.id) {
          ui.selectedPersonId = null;
        } else {
          ui.selectedPersonId = p.id;
          ui.swapSourceSeatId = null;
          if (window.innerWidth <= 880) switchMobileTab('canvas');
        }
        renderCanvas();
        renderRoster();
        updateContextBanner();
      });

      li.addEventListener('dragstart', (e) => {
        ui.draggingPersonId = p.id;
        ui.draggingFromSeatId = null;
        e.dataTransfer.setData('text/plain', p.id);
        e.dataTransfer.effectAllowed = 'move';
      });
      li.addEventListener('dragend', () => {
        ui.draggingPersonId = null;
        ui.draggingFromSeatId = null;
        el.canvasStage.querySelectorAll('.is-drop-target').forEach((n) => n.classList.remove('is-drop-target'));
      });

      li.appendChild(dot);
      li.appendChild(body);
      li.appendChild(badge);
      li.appendChild(editBtn);
      el.rosterList.appendChild(li);
    }
  }

  // ===== 座席イベント・配置ロジック =====
  function assignPersonToSeat(personId, seatId) {
    const target = findSeatById(seatId);
    if (!target) return;
    if (target.seat.locked) {
      showToast('この席は固定されているため変更できません', true);
      return;
    }
    const existing = personId ? findSeatOfPerson(personId) : null;
    if (existing && existing.seat.id === seatId) return;
    if (existing && existing.seat.locked) {
      showToast('元の席が固定されているため移動できません', true);
      return;
    }

    const displacedPersonId = target.seat.personId;
    if (existing) {
      existing.seat.personId = displacedPersonId || null;
    }
    target.seat.personId = personId || null;

    pushHistory();
    renderAll();
    const p = personId ? state.roster.find((x) => x.id === personId) : null;
    if (p) showToast(`${p.name} を配置しました`);
  }

  function swapSeats(seatIdA, seatIdB) {
    if (seatIdA === seatIdB) return;
    const a = findSeatById(seatIdA);
    const b = findSeatById(seatIdB);
    if (!a || !b) return;
    if (a.seat.locked || b.seat.locked) {
      showToast('固定された席は入れ替えできません', true);
      return;
    }
    const tmp = a.seat.personId;
    a.seat.personId = b.seat.personId;
    b.seat.personId = tmp;
    pushHistory();
    renderAll();
    showToast('座席を入れ替えました');
  }

  function bindSeatEvents(slot, desk, seat) {
    slot.addEventListener('click', (e) => {
      e.stopPropagation();
      ui.selectedDeskId = desk.id;

      // 名簿からのクリック割当
      if (ui.selectedPersonId) {
        const pid = ui.selectedPersonId;
        assignPersonToSeat(pid, seat.id);
        ui.selectedPersonId = null;
        ui.selectedSeatId = seat.id;
        renderAll();
        return;
      }

      // 席入替モード
      if (ui.mode === 'swap') {
        if (seat.locked) {
          showToast('固定された席は入れ替えできません', true);
          return;
        }
        if (!ui.swapSourceSeatId) {
          ui.swapSourceSeatId = seat.id;
          ui.selectedSeatId = seat.id;
        } else if (ui.swapSourceSeatId === seat.id) {
          ui.swapSourceSeatId = null;
        } else {
          swapSeats(ui.swapSourceSeatId, seat.id);
          ui.swapSourceSeatId = null;
          ui.selectedSeatId = seat.id;
        }
        renderAll();
        return;
      }

      ui.selectedSeatId = seat.id;
      renderAll();
    });

    // 席→席 ドラッグ入替
    slot.addEventListener('dragstart', (e) => {
      if (!seat.personId || seat.locked) {
        e.preventDefault();
        return;
      }
      ui.draggingPersonId = seat.personId;
      ui.draggingFromSeatId = seat.id;
      e.dataTransfer.setData('text/plain', seat.personId);
      e.dataTransfer.effectAllowed = 'move';
    });

    slot.addEventListener('dragover', (e) => {
      if (!ui.draggingPersonId && !e.dataTransfer.types.includes('text/plain')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = seat.locked ? 'none' : 'move';
      if (!seat.locked) slot.classList.add('is-drop-target');
    });

    slot.addEventListener('dragleave', () => {
      slot.classList.remove('is-drop-target');
    });

    slot.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      slot.classList.remove('is-drop-target');
      const pid = ui.draggingPersonId || e.dataTransfer.getData('text/plain');
      if (ui.draggingFromSeatId) {
        swapSeats(ui.draggingFromSeatId, seat.id);
      } else if (pid) {
        assignPersonToSeat(pid, seat.id);
      }
      ui.draggingPersonId = null;
      ui.draggingFromSeatId = null;
    });
  }

  // ===== 机の移動・リサイズ・描画 =====
  function getStageCoords(clientX, clientY) {
    const rect = el.canvasStage.getBoundingClientRect();
    return {
      x: (clientX - rect.left) / ui.zoom,
      y: (clientY - rect.top) / ui.zoom,
    };
  }

  function findAlignment(desk, left, top) {
    const tolerance = 10;
    const g = getRoomGeometry();
    const xTargets = [0, STAGE_W / 2, STAGE_W, g.x, g.x + g.widthPx];
    const yTargets = [0, STAGE_H / 2, STAGE_H, g.y, g.y + g.depthPx];
    const visual = getDeskVisualBounds(desk, left, top);
    state.desks.forEach((other) => {
      if (other.id === desk.id) return;
      const otherVisual = getDeskVisualBounds(other);
      xTargets.push(otherVisual.left, otherVisual.left + otherVisual.width / 2, otherVisual.left + otherVisual.width);
      yTargets.push(otherVisual.top, otherVisual.top + otherVisual.height / 2, otherVisual.top + otherVisual.height);
    });
    function nearestOffset(start, extent, targets) {
      let best = null;
      [0, extent / 2, extent].forEach((offset) => {
        targets.forEach((target) => {
          const distance = Math.abs(start + offset - target);
          if (distance <= tolerance && (!best || distance < best.distance)) best = { value: target - offset, line: target, distance };
        });
      });
      return best;
    }
    const ax = nearestOffset(visual.left, visual.width, xTargets);
    const ay = nearestOffset(visual.top, visual.height, yTargets);
    const showGuides = state.options.showAlignGuides;
    const shouldSnap = state.options.snapAlignGuides;
    const nextX = shouldSnap && ax ? clamp(left + ax.value - visual.left, -visual.offsetX, STAGE_W - visual.width - visual.offsetX) : left;
    const nextY = shouldSnap && ay ? clamp(top + ay.value - visual.top, -visual.offsetY, STAGE_H - visual.height - visual.offsetY) : top;
    const gx = showGuides && ax ? ax.line : null;
    const gy = showGuides && ay ? ay.line : null;
    el.alignmentGuides.hidden = gx === null && gy === null;
    const v = el.alignmentGuides.querySelector('.align-guide-x');
    const h = el.alignmentGuides.querySelector('.align-guide-y');
    v.hidden = gx === null;
    h.hidden = gy === null;
    if (gx !== null) v.style.left = `${gx}px`;
    if (gy !== null) h.style.top = `${gy}px`;
    return { x: nextX, y: nextY };
  }

  let dragState = null;

  function onDeskPointerDown(e, desk) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (ui.mode === 'draw' || ui.mode === 'assign' || ui.mode === 'swap') return;
    if (e.target.closest('.desk-resize-handle')) return;
    // 座席上の HTML drag を妨げないよう、人がいる座席の直接ドラッグ時は移動させない
    const seatSlot = e.target.closest('.seat-slot');
    if (seatSlot && seatSlot.draggable && e.pointerType === 'mouse') {
      ui.selectedDeskId = desk.id;
      return;
    }

    e.stopPropagation();
    ui.selectedDeskId = desk.id;
    const pt = getStageCoords(e.clientX, e.clientY);
    dragState = {
      type: 'move',
      desk,
      startX: pt.x,
      startY: pt.y,
      origX: desk.x,
      origY: desk.y,
      moved: false,
      pointerId: e.pointerId,
    };
    renderInspector();
    el.canvasStage.querySelectorAll('.desk-obj').forEach((n) => {
      n.classList.toggle('is-selected', n.dataset.deskId === desk.id);
    });
  }

  function startResizeDesk(e, desk) {
    e.stopPropagation();
    e.preventDefault();
    const pt = getStageCoords(e.clientX, e.clientY);
    dragState = {
      type: 'resize',
      desk,
      startX: pt.x,
      startY: pt.y,
      origW: desk.w,
      origH: desk.h,
      moved: false,
      pointerId: e.pointerId,
    };
  }

  el.canvasStage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (ui.mode === 'draw') {
      const pt = getStageCoords(e.clientX, e.clientY);
      const sx = clamp(snap(pt.x, state.options.snapGrid), 0, STAGE_W);
      const sy = clamp(snap(pt.y, state.options.snapGrid), 0, STAGE_H);
      dragState = { type: 'draw', startX: sx, startY: sy, curX: sx, curY: sy };
      el.drawPreview.style.left = `${sx}px`;
      el.drawPreview.style.top = `${sy}px`;
      el.drawPreview.style.width = '0px';
      el.drawPreview.style.height = '0px';
      el.drawPreview.textContent = DESK_DEFS[ui.drawType].name;
      el.drawPreview.hidden = false;
      return;
    }

    if (e.target === el.canvasStage) {
      ui.selectedDeskId = null;
      ui.selectedSeatId = null;
      renderAll();
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (!dragState) return;
    const pt = getStageCoords(e.clientX, e.clientY);

    if (dragState.type === 'move') {
      const dx = pt.x - dragState.startX;
      const dy = pt.y - dragState.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragState.moved = true;
      let nx = clamp(snap(dragState.origX + dx, state.options.snapGrid), 0, STAGE_W - dragState.desk.w);
      let ny = clamp(snap(dragState.origY + dy, state.options.snapGrid), 0, STAGE_H - dragState.desk.h);
      const aligned = findAlignment(dragState.desk, nx, ny);
      nx = aligned.x;
      ny = aligned.y;
      dragState.desk.x = nx;
      dragState.desk.y = ny;
      const node = el.canvasStage.querySelector(`[data-desk-id="${dragState.desk.id}"]`);
      if (node) {
        node.style.left = `${nx}px`;
        node.style.top = `${ny}px`;
      }
    } else if (dragState.type === 'resize') {
      const dx = pt.x - dragState.startX;
      const dy = pt.y - dragState.startY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) dragState.moved = true;
      dragState.desk.w = clamp(snap(dragState.origW + dx, state.options.snapGrid), 40, 900);
      dragState.desk.h = clamp(snap(dragState.origH + dy, state.options.snapGrid), 24, 600);
      const node = el.canvasStage.querySelector(`[data-desk-id="${dragState.desk.id}"]`);
      if (node) {
        node.style.width = `${dragState.desk.w}px`;
        node.style.height = `${dragState.desk.h}px`;
      }
    } else if (dragState.type === 'draw') {
      const cx = clamp(snap(pt.x, state.options.snapGrid), 0, STAGE_W);
      const cy = clamp(snap(pt.y, state.options.snapGrid), 0, STAGE_H);
      dragState.curX = cx;
      dragState.curY = cy;
      const x = Math.min(dragState.startX, cx);
      const y = Math.min(dragState.startY, cy);
      const w = Math.abs(cx - dragState.startX);
      const h = Math.abs(cy - dragState.startY);
      el.drawPreview.style.left = `${x}px`;
      el.drawPreview.style.top = `${y}px`;
      el.drawPreview.style.width = `${w}px`;
      el.drawPreview.style.height = `${h}px`;
    }
  });

  window.addEventListener('pointerup', () => {
    if (!dragState) return;
    const ds = dragState;
    dragState = null;

    if (ds.type === 'move' || ds.type === 'resize') {
      el.alignmentGuides.hidden = true;
      if (ds.moved) {
        pushHistory();
        renderAll();
      }
    } else if (ds.type === 'draw') {
      el.drawPreview.hidden = true;
      const x = Math.min(ds.startX, ds.curX);
      const y = Math.min(ds.startY, ds.curY);
      let w = Math.abs(ds.curX - ds.startX);
      let h = Math.abs(ds.curY - ds.startY);
      const def = DESK_DEFS[ui.drawType] || DESK_DEFS.single;
      if (w < 24 && h < 24) {
        w = def.w;
        h = def.h;
      } else {
        w = Math.max(40, w);
        h = Math.max(24, h);
      }
      const desk = createDesk(ui.drawType, clamp(x, 0, STAGE_W - w), clamp(y, 0, STAGE_H - h), { w, h });
      state.desks.push(desk);
      ui.selectedDeskId = desk.id;
      pushHistory();
      renderAll();
      showToast(`${def.name} を配置しました`);
    }
  });

  // ===== ランダム／非ランダム配置 =====
  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function placeRandomAll() {
    const seats = getOrderedSeats(state);
    if (seats.length === 0) {
      showToast('先に机を配置してください', true);
      return;
    }
    if (state.roster.length === 0) {
      showToast('名簿が空です。先に名簿を追加してください', true);
      return;
    }

    const lockedPersonIds = new Set();
    const unlockedSeats = [];
    for (const info of seats) {
      if (info.seat.locked) {
        if (info.seat.personId) lockedPersonIds.add(info.seat.personId);
      } else {
        info.seat.personId = null;
        unlockedSeats.push(info);
      }
    }

    const pool = shuffleArray(state.roster.filter((p) => !lockedPersonIds.has(p.id)));
    const targetSeats = shuffleArray(unlockedSeats);
    const count = Math.min(pool.length, targetSeats.length);
    for (let i = 0; i < count; i++) {
      targetSeats[i].seat.personId = pool[i].id;
    }

    pushHistory();
    renderAll();
    const unplaced = pool.length - count;
    showToast(unplaced > 0
      ? `ランダム配置しました（固定席を除く・未配置 ${unplaced}名）`
      : `ランダム配置しました（${count}名・固定席 ${lockedPersonIds.size}名維持）`);
  }

  function placeRandomUnassigned() {
    const seats = getOrderedSeats(state);
    const seatedIds = new Set(seats.map((i) => i.seat.personId).filter(Boolean));
    const emptySeats = shuffleArray(seats.filter((i) => !i.seat.locked && !i.seat.personId));
    const unassigned = shuffleArray(state.roster.filter((p) => !seatedIds.has(p.id)));

    if (unassigned.length === 0) {
      showToast('未配置のメンバーはいません');
      return;
    }
    if (emptySeats.length === 0) {
      showToast('空席（固定なし）がありません', true);
      return;
    }
    const count = Math.min(unassigned.length, emptySeats.length);
    for (let i = 0; i < count; i++) {
      emptySeats[i].seat.personId = unassigned[i].id;
    }
    pushHistory();
    renderAll();
    showToast(`未配置の ${count}名 をランダム配置しました`);
  }

  function placeRandomSpreadGroups() {
    const seats = getOrderedSeats(state);
    if (seats.length === 0 || state.roster.length === 0) {
      showToast('机と名簿を用意してください', true);
      return;
    }

    const lockedPersonIds = new Set();
    const unlockedSeats = [];
    for (const info of seats) {
      if (info.seat.locked) {
        if (info.seat.personId) lockedPersonIds.add(info.seat.personId);
      } else {
        info.seat.personId = null;
        unlockedSeats.push(info);
      }
    }

    const people = state.roster.filter((p) => !lockedPersonIds.has(p.id));
    // グループごとにシャッフルし、ラウンドロビンで並べ替える
    const buckets = new Map();
    people.forEach((p) => {
      const g = p.group || '__none__';
      if (!buckets.has(g)) buckets.set(g, []);
      buckets.get(g).push(p);
    });
    const bucketArrays = shuffleArray(Array.from(buckets.values()).map((arr) => shuffleArray(arr)));
    const interleaved = [];
    let added = true;
    while (added) {
      added = false;
      for (const b of bucketArrays) {
        if (b.length > 0) {
          interleaved.push(b.pop());
          added = true;
        }
      }
    }

    // 席座標から距離最大化を意識した簡易配置
    const remainingSeats = shuffleArray(unlockedSeats);
    const placed = seats
      .filter((i) => i.seat.locked && i.seat.personId)
      .map((i) => ({
        x: i.desk.x + i.desk.w / 2,
        y: i.desk.y + i.desk.h / 2,
        group: (state.roster.find((p) => p.id === i.seat.personId) || {}).group || '',
      }));

    let count = 0;
    for (const person of interleaved) {
      if (remainingSeats.length === 0) break;
      let bestIdx = 0;
      let bestScore = -1;
      for (let i = 0; i < remainingSeats.length; i++) {
        const s = remainingSeats[i];
        const sx = s.desk.x + s.desk.w / 2;
        const sy = s.desk.y + s.desk.h / 2;
        let minDist = 1e9;
        for (const pl of placed) {
          if (person.group && pl.group === person.group) {
            const dist = Math.hypot(sx - pl.x, sy - pl.y);
            if (dist < minDist) minDist = dist;
          }
        }
        const score = (minDist === 1e9 ? 10000 : minDist) + Math.random() * 40;
        if (score > bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }
      const chosen = remainingSeats.splice(bestIdx, 1)[0];
      chosen.seat.personId = person.id;
      placed.push({ x: chosen.desk.x + chosen.desk.w / 2, y: chosen.desk.y + chosen.desk.h / 2, group: person.group || '' });
      count++;
    }

    pushHistory();
    renderAll();
    showToast(`グループ分散ランダムで ${count}名 を配置しました`);
  }

  function placeOrdered(mode) {
    const seats = getOrderedSeats(state);
    if (seats.length === 0 || state.roster.length === 0) {
      showToast('机と名簿を用意してください', true);
      return;
    }
    const lockedPersonIds = new Set();
    const unlockedSeats = [];
    for (const info of seats) {
      if (info.seat.locked) {
        if (info.seat.personId) lockedPersonIds.add(info.seat.personId);
      } else {
        info.seat.personId = null;
        unlockedSeats.push(info);
      }
    }

    let sorted = state.roster.filter((p) => !lockedPersonIds.has(p.id));
    if (mode === 'name') {
      sorted.sort((a, b) => (a.kana || a.name).localeCompare(b.kana || b.name, 'ja'));
    } else if (mode === 'group') {
      sorted.sort((a, b) => {
        const ga = a.group || 'zzz';
        const gb = b.group || 'zzz';
        const cmp = ga.localeCompare(gb, 'ja');
        if (cmp !== 0) return cmp;
        return (a.kana || a.name).localeCompare(b.kana || b.name, 'ja');
      });
    }

    const count = Math.min(sorted.length, unlockedSeats.length);
    for (let i = 0; i < count; i++) {
      unlockedSeats[i].seat.personId = sorted[i].id;
    }

    pushHistory();
    renderAll();
    const label = mode === 'name' ? '名前順' : mode === 'group' ? 'グループ順' : '登録順';
    showToast(`${label}で ${count}名 を配置しました（固定席維持）`);
  }

  // ===== 操作イベント登録 =====
  function setMode(mode) {
    ui.mode = mode;
    if (mode !== 'swap') ui.swapSourceSeatId = null;
    if (mode !== 'assign') ui.selectedPersonId = null;
    document.querySelectorAll('.mode-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.mode === mode);
    });
    const hints = {
      select: '机をドラッグして移動・サイズ変更。名簿を席へドラッグすると配置できます。',
      draw: 'キャンバス上をドラッグして、選択中の机・備品を描いて配置します。',
      assign: '右の名簿から人を選び、配置したい席をクリックしてください。',
      swap: '入れ替えたい2つの席を順にクリックしてください（固定席は対象外）。',
    };
    el.modeHint.textContent = hints[mode] || '';
    renderCanvas();
    updateContextBanner();
  }

  function switchMobileTab(tab) {
    el.workbench.dataset.mobileView = tab;
    document.querySelectorAll('.mobile-tab').forEach((b) => {
      const active = b.dataset.mobileTab === tab;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', String(active));
    });
    if (tab === 'canvas') {
      setTimeout(fitZoom, 30);
    }
  }

  document.querySelectorAll('.mobile-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchMobileTab(btn.dataset.mobileTab));
  });

  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });

  el.btnContextCancel.addEventListener('click', () => {
    ui.selectedPersonId = null;
    ui.swapSourceSeatId = null;
    if (ui.mode === 'draw' || ui.mode === 'swap') setMode('select');
    else renderAll();
  });

  // 机パレット
  document.querySelectorAll('.palette-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const type = btn.dataset.deskType;
      ui.drawType = type;
      document.querySelectorAll('.palette-item').forEach((b) => b.classList.toggle('is-selected', b === btn));
      if (ui.mode === 'draw') {
        updateContextBanner();
        return;
      }
      // 通常モード時はクリックでキャンバス中央付近へ追加
      const def = DESK_DEFS[type];
      const offset = (state.desks.length % 6) * 20;
      const x = snap(clamp((STAGE_W - def.w) / 2 + offset - 40, 20, STAGE_W - def.w - 20), state.options.snapGrid);
      const y = snap(clamp((STAGE_H - def.h) / 2 + offset - 40, 20, STAGE_H - def.h - 20), state.options.snapGrid);
      const desk = createDesk(type, x, y);
      state.desks.push(desk);
      ui.selectedDeskId = desk.id;
      pushHistory();
      renderAll();
      showToast(`${def.name} を追加しました`);
    });
  });

  // テンプレート
  document.querySelectorAll('.tpl-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.template;
      const applyTpl = () => {
        const tpl = buildTemplate(key);
        state.desks = tpl.desks;
        if (key !== 'blank') state.title = tpl.title;
        ui.selectedDeskId = null;
        ui.selectedSeatId = null;
        ui.swapSourceSeatId = null;
        // 既存名簿があれば空き席へ先頭から自動はしない（手動・ランダム選択しやすいよう案内）
        el.chartTitle.value = state.title;
        pushHistory();
        renderAll();
        showToast(key === 'blank' ? '白紙キャンバスを作成しました' : `テンプレート「${tpl.title}」を読み込みました`);
      };
      if (state.desks.length > 0) {
        askConfirm('現在の机レイアウトをテンプレートで置き換えますか？（名簿は保持されます）', applyTpl);
      } else {
        applyTpl();
      }
    });
  });

  // 人数指定の自動レイアウト
  const autoSeatCountEl = $('autoSeatCount');
  const autoDeskTypeEl = $('autoDeskType');
  const btnAutoLayoutEl = $('btnAutoLayout');
  const btnMatchRosterEl = $('btnMatchRosterCount');

  document.querySelectorAll('.quick-count-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (autoSeatCountEl) autoSeatCountEl.value = btn.dataset.quickCount;
    });
  });

  if (btnMatchRosterEl) {
    btnMatchRosterEl.addEventListener('click', () => {
      if (state.roster.length === 0) {
        showToast('先に名簿を読み込むか追加してください', true);
        return;
      }
      autoSeatCountEl.value = String(clamp(state.roster.length, 1, 120));
      showToast(`名簿の ${state.roster.length}名 を人数欄に反映しました`);
    });
  }

  if (btnAutoLayoutEl) {
    btnAutoLayoutEl.addEventListener('click', () => {
      const count = clamp(parseInt(autoSeatCountEl.value, 10) || 0, 1, 120);
      if (!count) {
        showToast('1〜120の人数を入力してください', true);
        return;
      }
      autoSeatCountEl.value = String(count);
      const deskType = autoDeskTypeEl.value;
      const applyAuto = () => {
        const tpl = buildAutoLayout(count, deskType);
        state.desks = tpl.desks;
        state.title = tpl.title;
        ui.selectedDeskId = null;
        ui.selectedSeatId = null;
        ui.swapSourceSeatId = null;
        el.chartTitle.value = state.title;
        pushHistory();
        renderAll();
        showToast(`${tpl.typeShort}で ${tpl.count}席 のレイアウトを作成しました`);
      };
      if (state.desks.length > 0) {
        askConfirm(`現在のレイアウトを ${count}席 の自動配置で置き換えますか？（名簿は保持されます）`, applyAuto);
      } else {
        applyAuto();
      }
    });
  }

  // タイトル・サブタイトル
  el.chartTitle.addEventListener('input', () => {
    state.title = el.chartTitle.value;
    scheduleSave();
  });
  el.chartSubtitle.addEventListener('input', () => {
    state.subtitle = el.chartSubtitle.value;
    scheduleSave();
  });

  // 表示オプション
  el.optShowGrid.addEventListener('change', () => {
    state.options.showGrid = el.optShowGrid.checked;
    el.canvasStage.classList.toggle('show-grid', state.options.showGrid);
    scheduleSave();
  });
  el.optSnapGrid.addEventListener('change', () => {
    state.options.snapGrid = el.optSnapGrid.checked;
    scheduleSave();
  });
  el.optShowSeatNo.addEventListener('change', () => {
    state.options.showSeatNo = el.optShowSeatNo.checked;
    renderCanvas();
    scheduleSave();
  });
  el.optColorByGroup.addEventListener('change', () => {
    state.options.colorByGroup = el.optColorByGroup.checked;
    renderCanvas();
    scheduleSave();
  });
  el.optShowAlignGuides.addEventListener('change', () => {
    state.options.showAlignGuides = el.optShowAlignGuides.checked;
    if (!state.options.showAlignGuides) el.alignmentGuides.hidden = true;
    scheduleSave();
  });
  el.optSnapAlignGuides.addEventListener('change', () => {
    state.options.snapAlignGuides = el.optSnapAlignGuides.checked;
    scheduleSave();
  });
  el.optShowRoomMeasure.addEventListener('change', () => {
    state.options.showRoomMeasure = el.optShowRoomMeasure.checked;
    renderRoomMeasure();
    scheduleSave();
  });

  // 円形等分ガイドと円卓一括配置
  [el.circleDeskType, el.circleDeskCount, el.circleDiameter].forEach((input) => {
    input.addEventListener('input', () => {
      updateCircleControls();
      if (ui.circleGuideVisible) renderCircleGuide();
    });
  });
  el.btnCircleGuide.addEventListener('click', () => {
    ui.circleGuideVisible = !ui.circleGuideVisible;
    updateCircleControls();
    renderCircleGuide();
  });
  el.btnCircleArrange.addEventListener('click', () => {
    const count = clamp(parseInt(el.circleDeskCount.value, 10) || 8, 3, 16);
    const diameter = clamp(parseInt(el.circleDiameter.value, 10) || 420, 260, 560);
    const type = el.circleDeskType.value === 'round4' ? 'round4' : 'round6';
    const def = DESK_DEFS[type];
    const cx = STAGE_W / 2;
    const cy = STAGE_H / 2;
    const radius = diameter / 2;
    const edgeClearance = 40;
    const maxRadius = Math.min(STAGE_W / 2 - def.w / 2 - edgeClearance, STAGE_H / 2 - def.h / 2 - edgeClearance);
    if (radius > maxRadius) {
      showToast('円がキャンバス端に近すぎます。円径を小さくしてください', true);
      return;
    }
    const adjacentDistance = diameter * Math.sin(Math.PI / count);
    const mayOverlap = adjacentDistance < Math.max(def.w, def.h) + 8;
    const existingDesks = state.desks.slice();
    let overlapsExisting = false;
    const addedDesks = [];
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count - Math.PI / 2;
      const x = cx + Math.cos(angle) * radius - def.w / 2;
      const y = cy + Math.sin(angle) * radius - def.h / 2;
      const desk = createDesk(type, x, y, { label: `円卓${i + 1}` });
      const bounds = getDeskVisualBounds(desk);
      if (existingDesks.some((other) => {
        const otherBounds = getDeskVisualBounds(other);
        return bounds.left < otherBounds.left + otherBounds.width + 8
          && bounds.left + bounds.width + 8 > otherBounds.left
          && bounds.top < otherBounds.top + otherBounds.height + 8
          && bounds.top + bounds.height + 8 > otherBounds.top;
      })) overlapsExisting = true;
      addedDesks.push(desk);
    }
    state.desks.push(...addedDesks);
    ui.circleGuideVisible = false;
    ui.selectedDeskId = null;
    updateCircleControls();
    pushHistory();
    renderAll();
    const warnings = [];
    if (mayOverlap) warnings.push('円卓どうしが重なる可能性があります。円径を広げるか台数を減らしてください');
    if (overlapsExisting) warnings.push('既存の机・備品と重なる位置があります');
    showToast(`円周を${count}等分して、${count}台の円卓を追加しました${warnings.length ? `。${warnings.join('。')}` : ''}`);
  });

  // 部屋寸法（m）と縮尺を反映
  el.btnApplyRoomDimensions.addEventListener('click', () => {
    const widthM = Number(el.roomWidthM.value);
    const depthM = Number(el.roomDepthM.value);
    if (!Number.isFinite(widthM) || !Number.isFinite(depthM) || widthM < 2 || widthM > 40 || depthM < 2 || depthM > 40) {
      showToast('部屋の幅・奥行は2〜40mで入力してください', true);
      return;
    }
    const oldGeom = getRoomGeometry();
    const newRoom = { ...state.room, widthM, depthM };
    const newGeom = getRoomGeometry(newRoom);
    const ratio = newGeom.pxPerM / oldGeom.pxPerM;
    const roomMargin = Math.min(24, Math.max(0, Math.floor(Math.min(newGeom.widthPx, newGeom.depthPx) / 6)));
    const availableW = Math.max(1, newGeom.widthPx - roomMargin * 2);
    const availableH = Math.max(1, newGeom.depthPx - roomMargin * 2);
    let shrunkCount = 0;
    state.desks.forEach((desk) => {
      const relativeCenterX = (desk.x + desk.w / 2 - oldGeom.x) / oldGeom.widthPx;
      const relativeCenterY = (desk.y + desk.h / 2 - oldGeom.y) / oldGeom.depthPx;
      const scaledW = Math.max(1, desk.w * ratio);
      const scaledH = Math.max(1, desk.h * ratio);
      const scaledBounds = getRotatedSize(scaledW, scaledH, desk.angle);
      const fitRatio = Math.min(1, availableW / scaledBounds.width, availableH / scaledBounds.height);
      if (fitRatio < 0.999) shrunkCount++;
      desk.w = Math.max(1, Math.round(scaledW * fitRatio));
      desk.h = Math.max(1, Math.round(scaledH * fitRatio));
      const bounds = getRotatedSize(desk.w, desk.h, desk.angle);
      const targetCenterX = newGeom.x + clamp(relativeCenterX, 0, 1) * newGeom.widthPx;
      const targetCenterY = newGeom.y + clamp(relativeCenterY, 0, 1) * newGeom.depthPx;
      const minCenterX = newGeom.x + roomMargin + bounds.width / 2;
      const maxCenterX = newGeom.x + newGeom.widthPx - roomMargin - bounds.width / 2;
      const minCenterY = newGeom.y + roomMargin + bounds.height / 2;
      const maxCenterY = newGeom.y + newGeom.depthPx - roomMargin - bounds.height / 2;
      desk.x = Math.round(clamp(targetCenterX, Math.min(minCenterX, maxCenterX), Math.max(minCenterX, maxCenterX)) - desk.w / 2);
      desk.y = Math.round(clamp(targetCenterY, Math.min(minCenterY, maxCenterY), Math.max(minCenterY, maxCenterY)) - desk.h / 2);
    });
    state.room = newRoom;
    el.roomWidthM.value = widthM;
    el.roomDepthM.value = depthM;
    pushHistory();
    renderAll();
    showToast(`部屋寸法を ${widthM}m × ${depthM}m に合わせました${shrunkCount ? `。大きな机・備品 ${shrunkCount}個を部屋内に収めました` : ''}`);
  });
  el.roomSpacingScale.addEventListener('input', updateRoomSpacingLabel);
  $('btnApplyRoomSpacing').addEventListener('click', () => {
    const target = clamp(Number(el.roomSpacingScale.value) || 100, 70, 140);
    const current = Number(state.room.layoutScale) || 100;
    const ratio = target / current;
    const g = getRoomGeometry();
    const cx = g.x + g.widthPx / 2;
    const cy = g.y + g.depthPx / 2;
    state.desks.filter((desk) => !isFixtureType(desk.type)).forEach((desk) => {
      const centerX = desk.x + desk.w / 2;
      const centerY = desk.y + desk.h / 2;
      const visual = getDeskVisualBounds(desk);
      const halfRangeX = Math.max(0, (g.widthPx - visual.width - 36) / 2);
      const halfRangeY = Math.max(0, (g.depthPx - visual.height - 36) / 2);
      const nextCenterX = clamp(cx + (centerX - cx) * ratio, cx - halfRangeX, cx + halfRangeX);
      const nextCenterY = clamp(cy + (centerY - cy) * ratio, cy - halfRangeY, cy + halfRangeY);
      desk.x = Math.round(nextCenterX - desk.w / 2);
      desk.y = Math.round(nextCenterY - desk.h / 2);
    });
    state.room.layoutScale = target;
    pushHistory();
    renderAll();
    showToast(`机どうしの間隔を ${target}% に調整しました`);
  });

  // ズーム
  $('btnZoomOut').addEventListener('click', () => applyZoom(ui.zoom - 0.1));
  $('btnZoomIn').addEventListener('click', () => applyZoom(ui.zoom + 0.1));
  $('btnZoomFit').addEventListener('click', fitZoom);

  // Undo / Redo
  el.btnUndo.addEventListener('click', undo);
  el.btnRedo.addEventListener('click', redo);

  // インスペクタ操作
  el.inspLabel.addEventListener('input', () => {
    const desk = state.desks.find((d) => d.id === ui.selectedDeskId);
    if (!desk) return;
    desk.label = el.inspLabel.value;
    renderCanvas();
    scheduleSave();
  });
  el.inspSeats.addEventListener('change', () => {
    const desk = state.desks.find((d) => d.id === ui.selectedDeskId);
    if (!desk || isFixtureType(desk.type)) return;
    const count = clamp(parseInt(el.inspSeats.value, 10) || 1, 1, 10);
    while (desk.seats.length < count) desk.seats.push({ id: uid('s'), personId: null, locked: false });
    if (desk.seats.length > count) desk.seats = desk.seats.slice(0, count);
    if (desk.type !== 'round4' && desk.type !== 'round6' && count >= 2) {
      desk.w = Math.max(desk.w, count * 68);
    }
    pushHistory();
    renderAll();
  });
  el.inspSide.addEventListener('change', () => {
    const desk = state.desks.find((d) => d.id === ui.selectedDeskId);
    if (!desk || isFixtureType(desk.type)) return;
    desk.seatSide = el.inspSide.value;
    if (desk.seatSide === 'both' && desk.h < 130) desk.h = 150;
    pushHistory();
    renderAll();
  });
  el.inspW.addEventListener('change', () => {
    const desk = state.desks.find((d) => d.id === ui.selectedDeskId);
    if (!desk) return;
    desk.w = clamp(parseInt(el.inspW.value, 10) || desk.w, 36, 900);
    pushHistory();
    renderAll();
  });
  el.inspH.addEventListener('change', () => {
    const desk = state.desks.find((d) => d.id === ui.selectedDeskId);
    if (!desk) return;
    desk.h = clamp(parseInt(el.inspH.value, 10) || desk.h, 20, 600);
    pushHistory();
    renderAll();
  });
  document.querySelectorAll('[data-rotate]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const desk = state.desks.find((d) => d.id === ui.selectedDeskId);
      if (!desk) return;
      desk.angle = parseInt(btn.dataset.rotate, 10) || 0;
      pushHistory();
      renderAll();
    });
  });
  el.inspColors.querySelectorAll('.swatch').forEach((sw) => {
    sw.addEventListener('click', () => {
      const desk = state.desks.find((d) => d.id === ui.selectedDeskId);
      if (!desk) return;
      desk.theme = sw.dataset.theme;
      pushHistory();
      renderAll();
    });
  });
  el.btnDeskLock.addEventListener('click', () => {
    const desk = state.desks.find((d) => d.id === ui.selectedDeskId);
    if (!desk || isFixtureType(desk.type)) return;
    const allLocked = desk.seats.every((s) => s.locked);
    desk.seats.forEach((s) => { s.locked = !allLocked; });
    pushHistory();
    renderAll();
    showToast(!allLocked ? 'この机の全席を固定しました' : 'この机の固定を解除しました');
  });
  $('btnDeskDup').addEventListener('click', () => {
    const desk = state.desks.find((d) => d.id === ui.selectedDeskId);
    if (!desk) return;
    const copy = clone(desk);
    copy.id = uid('d');
    copy.x = clamp(copy.x + 20, 0, STAGE_W - copy.w);
    copy.y = clamp(copy.y + 20, 0, STAGE_H - copy.h);
    copy.seats = (copy.seats || []).map(() => ({ id: uid('s'), personId: null, locked: false }));
    state.desks.push(copy);
    ui.selectedDeskId = copy.id;
    pushHistory();
    renderAll();
    showToast('机を複製しました');
  });
  $('btnDeskDel').addEventListener('click', () => {
    if (!ui.selectedDeskId) return;
    state.desks = state.desks.filter((d) => d.id !== ui.selectedDeskId);
    ui.selectedDeskId = null;
    ui.selectedSeatId = null;
    pushHistory();
    renderAll();
    showToast('選択したパーツを削除しました');
  });

  // 座席クイックバー
  el.seatBarSelect.addEventListener('change', () => {
    if (!ui.selectedSeatId) return;
    const val = el.seatBarSelect.value;
    if (!val) {
      const f = findSeatById(ui.selectedSeatId);
      if (f && !f.seat.locked) {
        f.seat.personId = null;
        pushHistory();
        renderAll();
      }
    } else {
      assignPersonToSeat(val, ui.selectedSeatId);
    }
  });
  function rotateSelectedSeat(delta) {
    const found = findSeatById(ui.selectedSeatId);
    if (!found) return;
    const current = normalizeSeatTransform(found.seat);
    found.seat.angle = (current.angle + delta + 360) % 360;
    pushHistory();
    renderAll();
  }
  el.btnSeatRotateLeft.addEventListener('click', () => rotateSelectedSeat(-90));
  el.btnSeatRotateRight.addEventListener('click', () => rotateSelectedSeat(90));
  el.seatBarScale.addEventListener('input', () => {
    const found = findSeatById(ui.selectedSeatId);
    if (!found) return;
    found.seat.scale = Number(el.seatBarScale.value);
    el.seatBarScaleLabel.textContent = `${found.seat.scale}%`;
    renderCanvas();
  });
  el.seatBarScale.addEventListener('change', () => {
    if (!findSeatById(ui.selectedSeatId)) return;
    pushHistory();
    renderAll();
  });

  el.btnSeatLockToggle.addEventListener('click', () => {
    const f = findSeatById(ui.selectedSeatId);
    if (!f) return;
    f.seat.locked = !f.seat.locked;
    pushHistory();
    renderAll();
    showToast(f.seat.locked ? '席を固定しました' : '固定を解除しました');
  });
  $('btnSeatSwapStart').addEventListener('click', () => {
    if (!ui.selectedSeatId) return;
    const f = findSeatById(ui.selectedSeatId);
    if (f && f.seat.locked) {
      showToast('固定された席は入れ替えできません', true);
      return;
    }
    ui.mode = 'swap';
    ui.swapSourceSeatId = ui.selectedSeatId;
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === 'swap'));
    renderCanvas();
    updateContextBanner();
  });
  $('btnSeatUnassign').addEventListener('click', () => {
    const f = findSeatById(ui.selectedSeatId);
    if (!f) return;
    if (f.seat.locked) {
      showToast('固定された席は解除してから外してください', true);
      return;
    }
    f.seat.personId = null;
    pushHistory();
    renderAll();
  });
  $('btnSeatBarClose').addEventListener('click', () => {
    ui.selectedSeatId = null;
    renderAll();
  });

  // 配置ボタン
  $('btnRandomAll').addEventListener('click', placeRandomAll);
  $('btnRandomUnassigned').addEventListener('click', placeRandomUnassigned);
  $('btnRandomSpread').addEventListener('click', placeRandomSpreadGroups);
  $('btnOrderIndex').addEventListener('click', () => placeOrdered('index'));
  $('btnOrderName').addEventListener('click', () => placeOrdered('name'));
  $('btnOrderGroup').addEventListener('click', () => placeOrdered('group'));
  $('btnLockAll').addEventListener('click', () => {
    getOrderedSeats(state).forEach((i) => { i.seat.locked = true; });
    pushHistory();
    renderAll();
    showToast('全席を固定しました');
  });
  $('btnUnlockAll').addEventListener('click', () => {
    getOrderedSeats(state).forEach((i) => { i.seat.locked = false; });
    pushHistory();
    renderAll();
    showToast('全席の固定を解除しました');
  });
  $('btnClearSeats').addEventListener('click', () => {
    askConfirm('固定席以外の配置をすべてクリアしますか？', () => {
      let cleared = 0;
      getOrderedSeats(state).forEach((i) => {
        if (!i.seat.locked && i.seat.personId) {
          i.seat.personId = null;
          cleared++;
        }
      });
      pushHistory();
      renderAll();
      showToast(`固定席以外の ${cleared}席 をクリアしました`);
    });
  });

  // 名簿個別追加
  $('addPersonForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('newPersonName').value.trim();
    if (!name) return;
    const group = $('newPersonGroup').value.trim();
    const kana = $('newPersonKana').value.trim();
    state.roster.push({ id: uid('p'), name, kana, group, note: '' });
    $('newPersonName').value = '';
    $('newPersonKana').value = '';
    pushHistory();
    renderAll();
    showToast(`「${name}」を名簿に追加しました`);
  });

  // 名簿検索・フィルタ
  el.rosterSearch.addEventListener('input', () => {
    ui.rosterSearch = el.rosterSearch.value;
    renderRoster();
  });
  document.querySelectorAll('.filter-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      ui.rosterFilter = tab.dataset.filter;
      document.querySelectorAll('.filter-tab').forEach((t) => t.classList.toggle('is-active', t === tab));
      renderRoster();
    });
  });

  // 名簿全消去
  $('btnClearRoster').addEventListener('click', () => {
    if (state.roster.length === 0) return;
    askConfirm('名簿と全席の配置をすべて消去しますか？', () => {
      state.roster = [];
      getOrderedSeats(state).forEach((i) => { i.seat.personId = null; i.seat.locked = false; });
      ui.selectedPersonId = null;
      pushHistory();
      renderAll();
      showToast('名簿を全消去しました');
    });
  });

  // 名簿編集モーダル
  function openEditPersonModal(personId) {
    const p = state.roster.find((x) => x.id === personId);
    if (!p) return;
    $('editPersonId').value = p.id;
    $('editPersonName').value = p.name || '';
    $('editPersonKana').value = p.kana || '';
    $('editPersonGroup').value = p.group || '';
    $('editPersonNote').value = p.note || '';
    openModal('modalPerson');
  }
  $('btnSavePersonModal').addEventListener('click', () => {
    const id = $('editPersonId').value;
    const p = state.roster.find((x) => x.id === id);
    if (!p) return;
    const name = $('editPersonName').value.trim();
    if (!name) {
      showToast('氏名を入力してください', true);
      return;
    }
    p.name = name;
    p.kana = $('editPersonKana').value.trim();
    p.group = $('editPersonGroup').value.trim();
    p.note = $('editPersonNote').value.trim();
    closeModal('modalPerson');
    pushHistory();
    renderAll();
    showToast('メンバー情報を更新しました');
  });
  $('btnDeletePersonModal').addEventListener('click', () => {
    const id = $('editPersonId').value;
    const p = state.roster.find((x) => x.id === id);
    if (!p) return;
    state.roster = state.roster.filter((x) => x.id !== id);
    getOrderedSeats(state).forEach((i) => { if (i.seat.personId === id) i.seat.personId = null; });
    if (ui.selectedPersonId === id) ui.selectedPersonId = null;
    closeModal('modalPerson');
    pushHistory();
    renderAll();
    showToast(`「${p.name}」を削除しました`);
  });

  // ファイル一括読込 (CSV / XLSX / TSV)
  const dropzone = $('importDropzone');
  const fileInput = $('fileImportInput');
  dropzone.addEventListener('click', () => fileInput.click());
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('is-dragover');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('is-dragover');
    const file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) handleImportFile(file);
  });
  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    if (file) handleImportFile(file);
    fileInput.value = '';
  });

  async function handleImportFile(file) {
    try {
      const parsed = await window.SeatingParsers.parseRosterFile(file);
      if (!parsed.roster || parsed.roster.length === 0) {
        showToast('名簿データを読み取れませんでした。先頭列に氏名を入力してください。', true);
        return;
      }
      ui.pendingImportRows = parsed.roster;
      $('importSummaryText').textContent = `${file.name}（${parsed.sourceType}）から ${parsed.roster.length} 名を検出しました。`;
      const tbl = $('importPreviewTable');
      tbl.innerHTML = '<thead><tr><th>氏名</th><th>ふりがな</th><th>グループ</th><th>備考</th></tr></thead><tbody></tbody>';
      const tbody = tbl.querySelector('tbody');
      parsed.roster.slice(0, 12).forEach((r) => {
        const tr = document.createElement('tr');
        [r.name, r.kana, r.group, r.note].forEach((val) => {
          const td = document.createElement('td');
          td.textContent = val || '';
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      if (parsed.roster.length > 12) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 4;
        td.style.color = '#64748b';
        td.textContent = `…ほか ${parsed.roster.length - 12} 名`;
        tr.appendChild(td);
        tbody.appendChild(tr);
      }
      openModal('modalImport');
    } catch (err) {
      showToast(err.message || 'ファイルの読込に失敗しました', true);
    }
  }

  $('btnConfirmImport').addEventListener('click', () => {
    const rows = ui.pendingImportRows;
    if (!rows || rows.length === 0) return;
    const mode = document.querySelector('input[name="importMode"]:checked').value;
    const newPeople = rows.map((r) => ({ id: uid('p'), name: r.name, kana: r.kana, group: r.group, note: r.note }));
    if (mode === 'replace') {
      state.roster = newPeople;
      getOrderedSeats(state).forEach((i) => { i.seat.personId = null; i.seat.locked = false; });
    } else {
      state.roster.push(...newPeople);
    }
    ui.pendingImportRows = null;
    closeModal('modalImport');
    pushHistory();
    renderAll();
    showToast(`${newPeople.length} 名を${mode === 'replace' ? '読み込み（置き換え）' : '追加'}しました`);
  });

  // 貼り付け一括入力
  $('btnOpenPaste').addEventListener('click', () => {
    $('pasteTextarea').value = '';
    openModal('modalPaste');
  });
  $('btnConfirmPaste').addEventListener('click', () => {
    const text = $('pasteTextarea').value.trim();
    if (!text) {
      showToast('テキストを入力してください', true);
      return;
    }
    const rows = window.SeatingParsers.parseDelimitedText(text);
    const parsed = window.SeatingParsers.rowsToRoster(rows);
    if (parsed.length === 0) {
      showToast('有効な氏名が見つかりませんでした', true);
      return;
    }
    const mode = document.querySelector('input[name="pasteMode"]:checked').value;
    const newPeople = parsed.map((r) => ({ id: uid('p'), name: r.name, kana: r.kana, group: r.group, note: r.note }));
    if (mode === 'replace') {
      state.roster = newPeople;
      getOrderedSeats(state).forEach((i) => { i.seat.personId = null; i.seat.locked = false; });
    } else {
      state.roster.push(...newPeople);
    }
    closeModal('modalPaste');
    pushHistory();
    renderAll();
    showToast(`${newPeople.length} 名を${mode === 'replace' ? '置き換え' : '追加'}しました`);
  });

  // サンプル CSV / 名簿
  $('btnDownloadSampleCsv').addEventListener('click', () => {
    window.SeatingParsers.downloadSampleCsv();
    showToast('サンプルCSVをダウンロードしました');
  });
  $('btnLoadSampleRoster').addEventListener('click', () => {
    askConfirm('サンプル名簿（18名）で現在の名簿を置き換えますか？', () => {
      state.roster = SAMPLE_ROSTER_18.map((p) => ({ id: uid('p'), name: p.name, kana: p.kana, group: p.group, note: p.note }));
      getOrderedSeats(state).forEach((i) => { i.seat.personId = null; i.seat.locked = false; });
      pushHistory();
      renderAll();
      showToast('サンプル名簿（18名）を読み込みました');
    });
  });

  // ===== PDF出力・A4/A3印刷 =====
  function readPdfOptionsFromModal() {
    const opts = {
      paperSize: $('pdfPaperSize').value === 'A3' ? 'A3' : 'A4',
      orientation: $('pdfOrientation').value === 'portrait' ? 'portrait' : 'landscape',
      includeList: $('pdfIncludeList').checked,
      showSeatNo: $('pdfShowSeatNo').checked,
      showLocks: $('pdfShowLocks').checked,
      showGroupColor: $('pdfShowGroupColor').checked,
      showLegend: $('pdfShowLegend').checked,
      showRoomMeasure: el.pdfShowRoomMeasure.checked,
      colorMode: el.pdfColorMode.value === 'monochrome' ? 'monochrome' : 'color',
    };
    state.pdfOptions = opts;
    scheduleSave();
    return opts;
  }

  const pdfHelpers = {
    STAGE_W,
    STAGE_H,
    isFixtureType,
    getDeskTypeName,
    getOrderedSeats,
    getSeatMetaMap,
    getGroupColor,
    getRoomGeometry,
  };

  let pdfPreviewTimer = null;
  function updatePdfPreview() {
    clearTimeout(pdfPreviewTimer);
    pdfPreviewTimer = setTimeout(() => {
      try {
        const opts = readPdfOptionsFromModal();
        const canvas = window.SeatingPdf.renderChartPreview(state, opts, pdfHelpers);
        el.pdfPreviewImage.src = canvas.toDataURL('image/jpeg', 0.78);
        el.pdfPreviewImage.hidden = false;
        el.pdfPreviewStatus.hidden = true;
        el.pdfPreviewModeLabel.textContent = `${opts.colorMode === 'monochrome' ? '白黒' : 'カラー'}・${opts.paperSize}${opts.orientation === 'landscape' ? '横' : '縦'}／1ページ目`;
      } catch (err) {
        el.pdfPreviewImage.hidden = true;
        el.pdfPreviewStatus.hidden = false;
        el.pdfPreviewStatus.textContent = `プレビューを表示できません: ${err.message}`;
      }
    }, 120);
  }
  ['pdfPaperSize', 'pdfOrientation', 'pdfIncludeList', 'pdfShowSeatNo', 'pdfShowLocks', 'pdfShowGroupColor', 'pdfShowLegend', 'pdfShowRoomMeasure', 'pdfColorMode'].forEach((id) => {
    $(id).addEventListener('change', updatePdfPreview);
  });

  $('btnExportPdf').addEventListener('click', () => { openModal('modalPdf'); updatePdfPreview(); });
  $('btnPrint').addEventListener('click', () => { openModal('modalPdf'); updatePdfPreview(); });
  $('btnPrintFromMenu').addEventListener('click', () => {
    closeModal('modalProject');
    openModal('modalPdf');
    updatePdfPreview();
  });

  $('btnRunPdfExport').addEventListener('click', () => {
    const opts = readPdfOptionsFromModal();
    closeModal('modalPdf');
    try {
      const res = window.SeatingPdf.exportPdf(state, opts, pdfHelpers);
      showToast(`PDF保存完了: ${res.paperSize} ${res.orientation === 'landscape' ? 'ヨコ' : 'タテ'} / ${res.pages}ページ`);
    } catch (err) {
      showToast(`PDF生成に失敗しました: ${err.message}`, true);
    }
  });

  $('btnRunPrintWithSettings').addEventListener('click', () => {
    const opts = readPdfOptionsFromModal();
    closeModal('modalPdf');
    try {
      const res = window.SeatingPdf.printChart(state, opts, pdfHelpers);
      showToast(`印刷用シートを準備しました（${res.paperSize} ${res.orientation === 'landscape' ? 'ヨコ' : 'タテ'}）`);
    } catch (err) {
      showToast(`印刷準備に失敗しました: ${err.message}`, true);
    }
  });

  // ===== データ保存・CSV出力 =====
  $('btnProjectMenu').addEventListener('click', () => openModal('modalProject'));
  $('btnExportCsv').addEventListener('click', () => {
    const peopleMap = new Map(state.roster.map((p) => [p.id, p]));
    const rows = [['座席番号', '机・場所', '氏名', 'ふりがな', 'グループ', '備考', '固定']];
    const assignedIds = new Set();
    getOrderedSeats(state).forEach((info) => {
      const p = info.seat.personId ? peopleMap.get(info.seat.personId) : null;
      if (p) assignedIds.add(p.id);
      rows.push([
        info.seatNo,
        info.desk.label || getDeskTypeName(info.desk.type),
        p ? p.name : '',
        p ? (p.kana || '') : '',
        p ? (p.group || '') : '',
        p ? (p.note || '') : '',
        info.seat.locked ? '固定' : '',
      ]);
    });
    state.roster.filter((p) => !assignedIds.has(p.id)).forEach((p) => {
      rows.push(['未配置', '', p.name, p.kana || '', p.group || '', p.note || '', '']);
    });
    const csv = '\uFEFF' + rows.map((r) => r.map(window.SeatingParsers.escapeCsvCell).join(',')).join('\r\n') + '\r\n';
    const safeTitle = String(state.title || '座席表').replace(/[\\/:*?"<>|]/g, '_');
    window.SeatingParsers.downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${safeTitle}.csv`);
    showToast('座席表CSVを出力しました');
  });

  $('btnExportJson').addEventListener('click', () => {
    const safeTitle = String(state.title || '座席表').replace(/[\\/:*?"<>|]/g, '_');
    const json = JSON.stringify(state, null, 2);
    window.SeatingParsers.downloadBlob(new Blob([json], { type: 'application/json' }), `${safeTitle}.json`);
    showToast('プロジェクト(.json)を保存しました');
  });

  $('btnImportJsonTrigger').addEventListener('click', () => $('jsonImportInput').click());
  $('jsonImportInput').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data.desks) || !Array.isArray(data.roster)) {
        throw new Error('座席表プロジェクト形式ではありません。');
      }
      state = data;
      if (!state.options) state.options = { showGrid: true, snapGrid: true, showSeatNo: true, colorByGroup: true };
      state.options = Object.assign({ showGrid: true, snapGrid: true, showSeatNo: true, colorByGroup: true, showAlignGuides: true, snapAlignGuides: true, showRoomMeasure: false }, state.options);
      if (!state.room) state.room = { widthM: 9, depthM: 6, layoutScale: 100 };
      state.room = Object.assign({ widthM: 9, depthM: 6, layoutScale: 100 }, state.room);
      if (!state.pdfOptions) state.pdfOptions = { paperSize: 'A4', orientation: 'landscape', includeList: true, showSeatNo: true, showLocks: true, showGroupColor: true, showLegend: true, showRoomMeasure: false, colorMode: 'color' };
      state.pdfOptions = Object.assign({ paperSize: 'A4', orientation: 'landscape', includeList: true, showSeatNo: true, showLocks: true, showGroupColor: true, showLegend: true, showRoomMeasure: false, colorMode: 'color' }, state.pdfOptions);
      ui.selectedDeskId = null;
      ui.selectedSeatId = null;
      ui.selectedPersonId = null;
      closeModal('modalProject');
      syncInputsFromState();
      pushHistory();
      renderAll();
      showToast('プロジェクトを読み込みました');
    } catch (err) {
      showToast(err.message || 'JSONの読込に失敗しました', true);
    }
  });

  // キーボードショートカット
  window.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      if (!typing) {
        e.preventDefault();
        undo();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
      if (!typing) {
        e.preventDefault();
        redo();
      }
      return;
    }
    if (typing) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && ui.selectedDeskId) {
      e.preventDefault();
      state.desks = state.desks.filter((d) => d.id !== ui.selectedDeskId);
      ui.selectedDeskId = null;
      ui.selectedSeatId = null;
      pushHistory();
      renderAll();
      showToast('選択したパーツを削除しました');
      return;
    }
    if (e.key === 'Escape') {
      ui.selectedPersonId = null;
      ui.swapSourceSeatId = null;
      if (ui.mode === 'draw' || ui.mode === 'swap') setMode('select');
      else renderAll();
      return;
    }
    if (ui.selectedDeskId && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      const desk = state.desks.find((d) => d.id === ui.selectedDeskId);
      if (!desk) return;
      e.preventDefault();
      const step = e.shiftKey ? 20 : 5;
      if (e.key === 'ArrowUp') desk.y = clamp(desk.y - step, 0, STAGE_H - 20);
      if (e.key === 'ArrowDown') desk.y = clamp(desk.y + step, 0, STAGE_H - 20);
      if (e.key === 'ArrowLeft') desk.x = clamp(desk.x - step, 0, STAGE_W - 20);
      if (e.key === 'ArrowRight') desk.x = clamp(desk.x + step, 0, STAGE_W - 20);
      renderCanvas();
      scheduleSave();
    }
  });

  // 自動印刷前にも現在の設定でシート生成（Ctrl+P 時）
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(fitZoom, 80);
  });

  // 初期描画
  syncInputsFromState();
  renderAll();
  updateUndoButtons();
  requestAnimationFrame(fitZoom);
})();
