import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveWorkbook, XLSX_MIME } from '../src/lib/save';

interface FakeLink {
  href: string;
  download: string;
  rel: string;
  style: { display: string };
  click: () => void;
  remove: () => void;
}

interface FakeDocument {
  createElement: (tag: string) => FakeLink;
  body: { appendChild: (node: unknown) => void };
}

function stubDocument(): { links: FakeLink[]; clicks: number } {
  const links: FakeLink[] = [];
  const state = { clicks: 0 };
  const doc: FakeDocument = {
    createElement: () => {
      const link: FakeLink = {
        href: '',
        download: '',
        rel: '',
        style: { display: '' },
        click: () => {
          state.clicks += 1;
        },
        remove: () => {},
      };
      links.push(link);
      return link;
    },
    body: { appendChild: () => {} },
  };
  vi.stubGlobal('document', doc);
  return { links, get clicks() { return state.clicks; } } as never;
}

const bytes = new Uint8Array([1, 2, 3, 4]);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('saveWorkbook', () => {
  it('沒有 Web Share API 時改用下載', async () => {
    const recorder = stubDocument();
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('URL', {
      createObjectURL: () => 'blob:fake',
      revokeObjectURL: () => {},
    });

    const result = await saveWorkbook(bytes, 'report.xlsx');

    expect(result).toBe('downloaded');
    expect(recorder.links).toHaveLength(1);
    expect(recorder.links[0].download).toBe('report.xlsx');
    expect(recorder.links[0].href).toBe('blob:fake');
    expect(recorder.links[0].rel).toBe('noopener');
  });

  it('支援分享時使用 Web Share API', async () => {
    stubDocument();
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', {
      canShare: () => true,
      share,
    });
    vi.stubGlobal('URL', {
      createObjectURL: () => 'blob:fake',
      revokeObjectURL: () => {},
    });

    const result = await saveWorkbook(bytes, 'report.xlsx');

    expect(result).toBe('shared');
    expect(share).toHaveBeenCalledTimes(1);
    const payload = share.mock.calls[0][0] as { files: File[]; title: string };
    expect(payload.title).toBe('report.xlsx');
    expect(payload.files).toHaveLength(1);
    expect(payload.files[0].name).toBe('report.xlsx');
    expect(payload.files[0].type).toBe(XLSX_MIME);
  });

  it('用戶取消分享時回傳 cancelled 且不改動狀態', async () => {
    stubDocument();
    const abort = Object.assign(new Error('cancelled'), { name: 'AbortError' });
    vi.stubGlobal('navigator', {
      canShare: () => true,
      share: vi.fn().mockRejectedValue(abort),
    });
    vi.stubGlobal('URL', {
      createObjectURL: () => 'blob:fake',
      revokeObjectURL: () => {},
    });

    const result = await saveWorkbook(bytes, 'report.xlsx');

    expect(result).toBe('cancelled');
  });

  it('canShare 為 false 時退回下載', async () => {
    const recorder = stubDocument();
    vi.stubGlobal('navigator', {
      canShare: () => false,
      share: vi.fn(),
    });
    vi.stubGlobal('URL', {
      createObjectURL: () => 'blob:fake',
      revokeObjectURL: () => {},
    });

    const result = await saveWorkbook(bytes, 'report.xlsx');

    expect(result).toBe('downloaded');
    expect(recorder.links).toHaveLength(1);
  });

  it('分享丟出非取消錯誤時退回下載', async () => {
    const recorder = stubDocument();
    vi.stubGlobal('navigator', {
      canShare: () => true,
      share: vi.fn().mockRejectedValue(new Error('boom')),
    });
    vi.stubGlobal('URL', {
      createObjectURL: () => 'blob:fake',
      revokeObjectURL: () => {},
    });

    const result = await saveWorkbook(bytes, 'report.xlsx');

    expect(result).toBe('downloaded');
    expect(recorder.links).toHaveLength(1);
  });
});
