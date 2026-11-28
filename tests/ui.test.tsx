import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from '../src/App';
import { AdjStepper } from '../src/components/AdjStepper';
import { BottomBar } from '../src/components/BottomBar';
import { GroupModal } from '../src/components/GroupModal';
import { FileBar, type FileSlotInfo } from '../src/components/FileBar';
import { ItemCards } from '../src/components/ItemCards';
import { ItemTable } from '../src/components/ItemTable';
import { Toolbar } from '../src/components/Toolbar';
import type { RefValues } from '../src/lib/compare';
import type { ItemGroup } from '../src/lib/storage';
import { groupRowsByGroups } from '../src/lib/groups';
import { parseWorkbook } from '../src/lib/parse';
import { rowsForShop } from '../src/lib/select';

const fixturePath = fileURLToPath(new URL('./fixtures/sample.xlsx', import.meta.url));
const bytes = new Uint8Array(readFileSync(fixturePath));
const model = parseWorkbook(bytes, 'sample.xlsx');

const noop = () => {};

describe('UI', () => {
  it('初始畫面顯示上載區', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('載入出庫表檔案');
    expect(html).toContain('拖放');
  });

  it('ItemTable 渲染 MK 貨品並提供加/減輸入框', () => {    const mk = model.shops[0];
    const rows = rowsForShop(model.items, mk, { showHidden: false, showBlank: false });
    const html = renderToStaticMarkup(
      <ItemTable rows={rows} shop={mk} edits={new Map()} detailed refMap={null} peerLabel="2" onEdit={noop} />,
    );
    expect(html).toContain('牛肉スライス 2kg');
    expect(html).toContain('adj-input');
    expect(html).toContain('加/減');
    expect(html).toContain('28');
  });

  it('ItemTable 依群組模式渲染：群組標題在前', () => {
    const mk = model.shops[0];
    const rows = groupRowsByGroups(
      rowsForShop(model.items, mk, { showHidden: false, showBlank: false }),
      [{ id: 'g1', name: '精選', codes: ['100010'] }],
    );
    const html = renderToStaticMarkup(
      <ItemTable rows={rows} shop={mk} edits={new Map()} detailed refMap={null} peerLabel="2" onEdit={noop} />,
    );
    expect(html).toContain('精選');
    const firstSection = html.indexOf('section-row');
    const itemPos = html.indexOf('精選');
    expect(itemPos).toBeGreaterThan(-1);
    expect(firstSection).toBeLessThan(html.indexOf('adj-input'));
  });

  it('隱藏列以唯讀方式渲染（沒有輸入框）', () => {
    const mk = model.shops[0];
    const rows = rowsForShop(model.items, mk, { showHidden: true, showBlank: false });
    const hiddenRows = rows.filter((r) => r.item.hidden && !r.section);
    expect(hiddenRows.length).toBeGreaterThan(0);
    const html = renderToStaticMarkup(
      <ItemTable rows={hiddenRows} shop={mk} edits={new Map()} detailed refMap={null} peerLabel="2" onEdit={noop} />,
    );
    expect(html).not.toContain('adj-input');
  });
});

describe('AdjStepper', () => {
  const base = {
    code: '100010',
    value: '',
    original: '',
    invalid: false,
    changed: false,
    multiple: 4,
    belowFloor: false,
    floor: -28,
    onChange: noop,
    onRevert: noop,
  };

  it('渲染 +/− 按鈕並有無障礙標籤', () => {
    const html = renderToStaticMarkup(<AdjStepper {...base} />);
    expect(html).toContain('aria-label="減少 100010 的加減 4"');
    expect(html).toContain('aria-label="增加 100010 的加減 4"');
    expect(html).toContain('step-btn');
    expect(html).toContain('−');
    expect(html).toContain('+');
  });

  it('輸入框使用數字鍵盤設定', () => {
    const html = renderToStaticMarkup(<AdjStepper {...base} />);
    expect(html).toMatch(/inputmode="decimal"/i);
    expect(html).toMatch(/enterkeyhint="done"/i);
    expect(html).toContain('pattern="[0-9]*"');
    expect(html).toMatch(/autocomplete="off"/i);
    expect(html).toContain('type="text"');
  });

  it('改動時加上標記樣式', () => {
    const html = renderToStaticMarkup(<AdjStepper {...base} value="3" original="0" changed />);
    expect(html).toContain('stepper is-changed');
    expect(html).toContain('adj-input is-changed');
  });

  it('無效值加上錯誤樣式', () => {
    const html = renderToStaticMarkup(<AdjStepper {...base} value="abc" invalid />);
    expect(html).toContain('is-invalid');
  });
});

describe('ItemCards', () => {
  it('手機卡片渲染貨品、數值與步進按鈕', () => {
    const mk = model.shops[0];
    const rows = rowsForShop(model.items, mk, { showHidden: false, showBlank: false });
    const html = renderToStaticMarkup(
      <ItemCards rows={rows} shop={mk} edits={new Map()} detailed refMap={null} peerLabel="2" onEdit={noop} />,
    );
    expect(html).toContain('card-list');
    expect(html).toContain('100010');
    expect(html).toContain('牛肉スライス 2kg');
    expect(html).toContain('step-btn');
    expect(html).toContain('Total');
    expect(html).not.toContain('<table');
  });

  it('隱藏列卡片沒有步進按鈕', () => {
    const mk = model.shops[0];
    const rows = rowsForShop(model.items, mk, { showHidden: true, showBlank: false });
    const hiddenRows = rows.filter((r) => r.item.hidden && !r.section);
    const html = renderToStaticMarkup(
      <ItemCards rows={hiddenRows} shop={mk} edits={new Map()} detailed refMap={null} peerLabel="2" onEdit={noop} />,
    );
    expect(html).not.toContain('step-btn');
    expect(html).toContain('card-readonly');
  });

  it('區段標題渲染為分段標題', () => {
    const mk = model.shops[0];
    const rows = rowsForShop(model.items, mk, { showHidden: true, showBlank: false });
    const html = renderToStaticMarkup(
      <ItemCards rows={rows} shop={mk} edits={new Map()} detailed refMap={null} peerLabel="2" onEdit={noop} />,
    );
    expect(html).toContain('card-section');
  });
});

describe('簡單模式（預設）', () => {
  const mk = model.shops[0];
  const rows = rowsForShop(model.items, mk, { showHidden: false, showBlank: false });

  it('ItemTable 只顯示中文名、單位、早貨、午貨、加減、Total', () => {
    const html = renderToStaticMarkup(
      <ItemTable rows={rows} shop={mk} edits={new Map()} detailed={false} refMap={null} peerLabel="2" onEdit={noop} />,
    );
    expect(html).toContain('中文名');
    expect(html).toContain('單位');
    expect(html).toContain('早貨');
    expect(html).toContain('午貨');
    expect(html).toContain('加/減');
    expect(html).toContain('Total');
    expect(html).not.toContain('貨號');
    expect(html).not.toContain('日文名');
    expect(html).not.toContain('分類');
    expect(html).not.toContain('倍數');
    expect(html).not.toContain('牛肉スライス 2kg');
    expect(html).toContain('牛肉片');
  });

  it('詳細模式會顯示貨號、日文名、倍數', () => {
    const html = renderToStaticMarkup(
      <ItemTable rows={rows} shop={mk} edits={new Map()} detailed refMap={null} peerLabel="2" onEdit={noop} />,
    );
    expect(html).toContain('貨號');
    expect(html).toContain('日文名');
    expect(html).toContain('倍數');
    expect(html).toContain('100010');
  });

  it('簡單模式卡片不顯示貨號與列號', () => {
    const html = renderToStaticMarkup(
      <ItemCards rows={rows} shop={mk} edits={new Map()} detailed={false} refMap={null} peerLabel="2" onEdit={noop} />,
    );
    expect(html).toContain('牛肉片');
    expect(html).not.toContain('card-code');
    expect(html).not.toContain('card-row');
    expect(html).not.toContain('card-mult');
    expect(html).toContain('card-unit-inline');
  });
});

describe('對照功能', () => {
  const mk = model.shops[0];
  const rows = rowsForShop(model.items, mk, { showHidden: false, showBlank: false });

  function refFor(rowNum: number, overrides: Partial<RefValues> = {}): RefValues {
    const item = model.items.find((i) => i.row === rowNum)!;
    const cell = (col: number) => {
      const value = item.cells[col]?.value;
      return typeof value === 'number' ? value : null;
    };
    return {
      row: rowNum,
      early: cell(mk.earlyCol),
      noon: cell(mk.noonCol),
      adj: cell(mk.adjCol),
      total: cell(mk.totalCol),
      adjText: null,
      ...overrides,
    };
  }

  const mkRefMap = (): Map<string, RefValues> => {
    const map = new Map<string, RefValues>();
    for (const row of rows) {
      if (row.section) continue;
      map.set(row.item.code, refFor(row.item.row));
    }
    return map;
  };

  it('只有一份檔案時不顯示對照相關欄位', () => {
    const html = renderToStaticMarkup(
      <ItemTable rows={rows} shop={mk} edits={new Map()} detailed refMap={null} peerLabel="2" onEdit={noop} />,
    );
    expect(html).not.toContain('差異');
    expect(html).not.toContain('套用');
    expect(html).not.toContain('ref-cell');
  });

  it('有第二份檔案時顯示代號欄、差異欄與套用按鈕', () => {
    const html = renderToStaticMarkup(
      <ItemTable rows={rows} shop={mk} edits={new Map()} detailed refMap={mkRefMap()} peerLabel="2" onEdit={noop} />,
    );
    expect(html).toContain('差異');
    expect(html).toContain('套用');
    expect(html).toContain('ref-cell');
    expect(html).toContain('adopt-btn');
    expect(html).toContain('檔案 2 的數值');
  });

  it('相同數值時沒有 has-diff 標記', () => {
    const html = renderToStaticMarkup(
      <ItemTable rows={rows} shop={mk} edits={new Map()} detailed refMap={mkRefMap()} peerLabel="2" onEdit={noop} />,
    );
    expect(html).not.toContain('has-diff');
  });

  it('Total 不同時標記 has-diff 並顯示差異', () => {
    const map = mkRefMap();
    const first = rows.find((r) => !r.section)!;
    const ref = map.get(first.item.code)!;
    map.set(first.item.code, { ...ref, total: (ref.total ?? 0) + 8 });
    const html = renderToStaticMarkup(
      <ItemTable rows={rows} shop={mk} edits={new Map()} detailed refMap={map} peerLabel="2" onEdit={noop} />,
    );
    expect(html).toContain('has-diff');
    expect(html).toContain('diff-cell is-diff');
    expect(html).toContain('+8');
  });

  it('對照檔缺少貨品時顯示 — 且沒有套用按鈕', () => {
    const map = mkRefMap();
    const first = rows.find((r) => !r.section)!;
    map.delete(first.item.code);
    const html = renderToStaticMarkup(
      <ItemTable
        rows={[first]}
        shop={mk}
        edits={new Map()}
        detailed
        refMap={map}
        peerLabel="2"
        onEdit={noop}
      />,
    );
    expect(html).toContain('—');
    expect(html).not.toContain('adopt-btn');
  });

  it('對照檔加/減為文字時不可套用', () => {
    const map = mkRefMap();
    const first = rows.find((r) => !r.section)!;
    const ref = map.get(first.item.code)!;
    map.set(first.item.code, { ...ref, adj: null, adjText: '待定' });
    const html = renderToStaticMarkup(
      <ItemTable
        rows={[first]}
        shop={mk}
        edits={new Map()}
        detailed
        refMap={map}
        peerLabel="2"
        onEdit={noop}
      />,
    );
    expect(html).not.toContain('adopt-btn');
  });

  it('section 列的 colSpan 在有對照時加 3', () => {
    const all = rowsForShop(model.items, mk, { showHidden: true, showBlank: true });
    const sectionOnly = all.filter((r) => r.section).slice(0, 1);
    const simple = renderToStaticMarkup(
      <ItemTable rows={sectionOnly} shop={mk} edits={new Map()} detailed={false} refMap={null} peerLabel="2" onEdit={noop} />,
    );
    const withRef = renderToStaticMarkup(
      <ItemTable rows={sectionOnly} shop={mk} edits={new Map()} detailed={false} refMap={mkRefMap()} peerLabel="2" onEdit={noop} />,
    );
    expect(simple).toContain('colSpan="6"');
    expect(withRef).toContain('colSpan="9"');
  });

  it('卡片模式顯示對照行與採用按鈕', () => {
    const map = mkRefMap();
    const first = rows.find((r) => !r.section)!;
    const ref = map.get(first.item.code)!;
    map.set(first.item.code, { ...ref, total: (ref.total ?? 0) + 4 });
    const html = renderToStaticMarkup(
      <ItemCards rows={[first]} shop={mk} edits={new Map()} detailed={false} refMap={map} peerLabel="2" onEdit={noop} />,
    );
    expect(html).toContain('card-ref');
    expect(html).toContain('card-diff');
    expect(html).toContain('套用');
    expect(html).toContain('has-diff');
  });
});

describe('FileBar / BottomBar', () => {
  const slots = (a: number, b: number | null): FileSlotInfo[] => [
    { slot: '1', fileName: 'sheet1.xlsx', changeCount: a, invalidCount: 0, busy: false },
    {
      slot: '2',
      fileName: b === null ? null : 'sheet2.xlsx',
      changeCount: b ?? 0,
      invalidCount: 0,
      busy: false,
    },
  ];

  const noopSlot = () => {};

  it('兩份都已載入時顯示兩格與兩個匯出按鈕', () => {
    const html = renderToStaticMarkup(
      <FileBar
        slots={slots(3, 0)}
        activeSlot="1"
        onSelect={noopSlot}
        onExport={noopSlot}
        onRemove={noopSlot}
        onAdd={noopSlot}
      />,
    );
    expect(html).toContain('sheet1.xlsx');
    expect(html).toContain('sheet2.xlsx');
    expect(html).toContain('aria-pressed="true"');
    expect(html.match(/file-card-export/g)?.length).toBe(2);
    expect(html).toContain('3 項未匯出');
  });

  it('未載入的槽位顯示載入按鈕', () => {
    const html = renderToStaticMarkup(
      <FileBar
        slots={slots(3, null)}
        activeSlot="1"
        onSelect={noopSlot}
        onExport={noopSlot}
        onRemove={noopSlot}
        onAdd={noopSlot}
      />,
    );
    expect(html).toContain('載入檔案');
    expect(html.match(/file-card-export/g)?.length).toBe(1);
  });

  it('該份無改動時其匯出按鈕停用、有改動時可按', () => {
    const html = renderToStaticMarkup(
      <FileBar
        slots={slots(0, 2)}
        activeSlot="1"
        onSelect={noopSlot}
        onExport={noopSlot}
        onRemove={noopSlot}
        onAdd={noopSlot}
      />,
    );
    const buttons = [...html.matchAll(/<button[^>]*class="file-card-export"[^>]*>/g)].map(
      (m) => m[0],
    );
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toContain('disabled');
    expect(buttons[1]).not.toContain('disabled');
  });

  it('手機 compact 模式只顯示「匯出」兩個字，不含代號與數量', () => {
    const html = renderToStaticMarkup(
      <FileBar
        slots={slots(0, 3)}
        activeSlot="1"
        onSelect={noopSlot}
        onExport={noopSlot}
        onRemove={noopSlot}
        onAdd={noopSlot}
        variant="compact"
      />,
    );
    const labels = [...html.matchAll(/<button[^>]*class="file-card-export"[^>]*>([^<]*)<\/button>/g)].map(
      (m) => m[1],
    );
    expect(labels).toEqual(['匯出', '匯出']);
    expect(html).not.toContain('file-card-badge');
    expect(html).not.toContain('file-card-name');
    expect(html).not.toContain('file-card-count');
    expect(html).not.toContain('項未匯出');
    expect(html).not.toContain('??');
  });

  it('手機 compact 模式以 aria-label 區分兩份檔案', () => {
    const html = renderToStaticMarkup(
      <FileBar
        slots={slots(1, 1)}
        activeSlot="1"
        onSelect={noopSlot}
        onExport={noopSlot}
        onRemove={noopSlot}
        onAdd={noopSlot}
        variant="compact"
      />,
    );
    expect(html).toContain('aria-label="匯出檔案 ①"');
    expect(html).toContain('aria-label="匯出檔案 ②"');
    expect(html).toContain('aria-label="編輯檔案 ①"');
    expect(html).toContain('aria-label="編輯檔案 ②"');
  });

  it('手機 compact 模式無改動時匯出仍停用', () => {
    const html = renderToStaticMarkup(
      <FileBar
        slots={slots(0, 2)}
        activeSlot="1"
        onSelect={noopSlot}
        onExport={noopSlot}
        onRemove={noopSlot}
        onAdd={noopSlot}
        variant="compact"
      />,
    );
    const buttons = [...html.matchAll(/<button[^>]*class="file-card-export"[^>]*>/g)].map(
      (m) => m[0],
    );
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toContain('disabled');
    expect(buttons[1]).not.toContain('disabled');
  });

  it('桌面模式的匯出按鈕顯示「匯出」並保留檔名與數量', () => {
    const html = renderToStaticMarkup(
      <FileBar
        slots={slots(2, 0)}
        activeSlot="1"
        onSelect={noopSlot}
        onExport={noopSlot}
        onRemove={noopSlot}
        onAdd={noopSlot}
      />,
    );
    expect(html).toContain('>匯出</button>');
    expect(html).toContain('sheet1.xlsx');
    expect(html).toContain('file-card-badge');
    expect(html).toContain('2 項未匯出');
    expect(html).not.toContain('??');
  });

  it('BottomBar 內含檔案切換列', () => {
    const html = renderToStaticMarkup(
      <BottomBar
        slots={slots(1, 0)}
        activeSlot="2"
        onSelect={noopSlot}
        onExport={noopSlot}
        onRemove={noopSlot}
        onAdd={noopSlot}
      />,
    );
    expect(html).toContain('file-bar');
    expect(html).toContain('sheet1.xlsx');
    expect(html).toContain('sheet2.xlsx');
  });
});

describe('Toolbar 狀態列', () => {
  const slots: FileSlotInfo[] = [
    { slot: '1', fileName: 'sheet1.xlsx', changeCount: 3, invalidCount: 0, busy: false },
    { slot: '2', fileName: 'sheet2.xlsx', changeCount: 0, invalidCount: 0, busy: false },
  ];

  const baseProps = {
    slots,
    activeSlot: '1' as const,
    activeFileName: 'sheet1.xlsx',
    onSelectSlot: noop,
    onExportSlot: noop,
    onRemoveSlot: noop,
    onAddSlot: noop,
    shops: model.shops,
    shopId: model.shops[0].id,
    onShopChange: noop,
    query: '',
    onQueryChange: noop,
    showBlank: true,
    onShowBlankChange: noop,
    showHidden: false,
    onShowHiddenChange: noop,
    detailed: false,
    onDetailedChange: noop,
    hasPeer: true,
    onlyDiff: false,
    onOnlyDiffChange: noop,
    changeCount: 3,
    invalidCount: 0,
    textCount: 0,
    onConvertText: noop,
    onOpenGroups: noop,
    groupMode: false,
    onGroupModeChange: noop,
    savedAt: null,
    restoredAt: null,
    exportedAt: null,
    onReset: noop,
    onClearCurrent: noop,
    onDiscardDraft: noop,
  };

  it('手機不顯示「項未匯出」', () => {
    const html = renderToStaticMarkup(<Toolbar {...baseProps} isMobile />);
    expect(html).not.toContain('項未匯出');
    expect(html).not.toContain('file-bar');
  });

  it('桌面顯示「項未匯出」與檔案切換列', () => {
    const html = renderToStaticMarkup(<Toolbar {...baseProps} isMobile={false} />);
    expect(html).toContain('3 項未匯出');
    expect(html).toContain('file-bar');
  });

  it('手機仍保留已匯出與自動暫存提示', () => {
    const html = renderToStaticMarkup(
      <Toolbar {...baseProps} isMobile savedAt={Date.now()} exportedAt={Date.now()} />,
    );
    expect(html).toContain('已匯出');
    expect(html).toContain('已自動暫存');
  });

  it('桌面顯示「貨品群組」與「依群組顯示」、手機顯示「群組」', () => {
    const desktop = renderToStaticMarkup(<Toolbar {...baseProps} isMobile={false} />);
    expect(desktop).toContain('貨品群組');
    expect(desktop).toContain('依群組顯示');
    const mobile = renderToStaticMarkup(<Toolbar {...baseProps} isMobile />);
    expect(mobile).toContain('群組');
    expect(mobile).not.toContain('分類排序');
  });
});

describe('GroupModal', () => {
  const items = [
    { code: '100010', nameJp: '牛肉', nameZh: '牛肉片' },
    { code: '100020', nameJp: '紅茶', nameZh: '紅茶液' },
    { code: '100030', nameJp: '抹茶', nameZh: '抹茶粉' },
  ];
  const groups: ItemGroup[] = [
    { id: 'g1', name: '火鍋組', codes: ['100010'] },
    { id: 'g2', name: '茶飲組', codes: [] },
  ];

  it('列出群組與成員數', () => {
    const html = renderToStaticMarkup(
      <GroupModal items={items} groups={groups} onChange={noop} onClose={noop} />,
    );
    expect(html).toContain('火鍋組');
    expect(html).toContain('1 項');
    expect(html).toContain('茶飲組');
    expect(html).toContain('0 項');
    expect(html).toContain('上移 火鍋組');
    expect(html).toContain('下移 火鍋組');
  });

  it('第一個群組的上移停用、最後一個的下移停用', () => {
    const html = renderToStaticMarkup(
      <GroupModal items={items} groups={groups} onChange={noop} onClose={noop} />,
    );
    const up = /<button[^>]*aria-label="上移 火鍋組"[^>]*>/.exec(html)?.[0] ?? '';
    expect(up).toContain('disabled');
    const down = /<button[^>]*aria-label="下移 茶飲組"[^>]*>/.exec(html)?.[0] ?? '';
    expect(down).toContain('disabled');
    const upB = /<button[^>]*aria-label="上移 茶飲組"[^>]*>/.exec(html)?.[0] ?? '';
    expect(upB).not.toContain('disabled');
  });

  it('空群組顯示提示、成員以貨號+名稱顯示', () => {
    const html = renderToStaticMarkup(
      <GroupModal items={items} groups={groups} onChange={noop} onClose={noop} />,
    );
    expect(html).toContain('100010　牛肉片');
    const empty = renderToStaticMarkup(
      <GroupModal items={items} groups={[]} onChange={noop} onClose={noop} />,
    );
    expect(empty).toContain('還沒有群組，先新增一個吧。');
  });

  it('新增群組輸入框與按鈕存在', () => {
    const html = renderToStaticMarkup(
      <GroupModal items={items} groups={groups} onChange={noop} onClose={noop} />,
    );
    expect(html).toContain('新群組名稱');
    expect(html).toContain('新增群組');
    expect(html).toContain('搜尋貨號 / 日文名 / 中文名');
  });
});