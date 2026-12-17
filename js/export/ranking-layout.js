// ============================================================
// export/ranking-layout.js — จัด "ตัวเลขยอดฮิต" เป็นตาราง 2 มิติ (ใช้ร่วม CSV/Excel)
//   อันดับ | เลข 2 ตัว | มูลค่า |   | อันดับ | เลข 3 ตัว | มูลค่า
// ============================================================

/**
 * @param {ReturnType<import('../core/ranking.js').rankNumbers>} ranking
 * @param {string} title  เช่น "ตัวเลขยอดฮิต — บอย — ทุกแผ่น (12 แผ่น)"
 * @returns {{ rows: (string|number|null)[][], boldRows: number[], freezeRows: number }}
 */
export function rankingToGrid(ranking, title) {
  const { groups } = ranking;
  const width = groups.length * 4 - 1;
  const rows = [];
  const boldRows = [0, 1, 2];

  rows.push([title, ...Array(width - 1).fill(null)]);
  rows.push(groups.flatMap((g, i) => [g.label, null, null, ...(i < groups.length - 1 ? [null] : [])]));
  rows.push(groups.flatMap((g, i) => ['อันดับ', 'เลข', 'มูลค่า', ...(i < groups.length - 1 ? [null] : [])]));

  const longest = Math.max(0, ...groups.map((g) => g.items.length));
  for (let r = 0; r < longest; r++) {
    rows.push(
      groups.flatMap((g, i) => {
        const it = g.items[r];
        const cells = it ? [it.rank, it.num, it.total] : [null, null, null]; // เลขเป็นข้อความ (0 นำหน้าไม่หาย)
        return i < groups.length - 1 ? [...cells, null] : cells;
      }),
    );
  }

  boldRows.push(rows.length);
  rows.push(groups.flatMap((g, i) => ['รวม', null, g.sum, ...(i < groups.length - 1 ? [null] : [])]));
  return { rows, boldRows, freezeRows: 3 };
}
