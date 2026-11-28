interface DomParserLike {
  parseFromString(source: string, mimeType: string): Document;
}

interface DomSerializerLike {
  serializeToString(node: Node): string;
}

type ParserCtor = new () => DomParserLike;
type SerializerCtor = new () => DomSerializerLike;

function parserCtor(): ParserCtor {
  const ctor = (globalThis as unknown as { DOMParser?: ParserCtor }).DOMParser;
  if (!ctor) throw new Error('找不到 DOMParser（瀏覽器環境或測試 setup 未載入）');
  return ctor;
}

function serializerCtor(): SerializerCtor {
  const ctor = (globalThis as unknown as { XMLSerializer?: SerializerCtor }).XMLSerializer;
  if (!ctor) throw new Error('找不到 XMLSerializer（瀏覽器環境或測試 setup 未載入）');
  return ctor;
}

export const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n';

export function parseXml(text: string): Document {
  const Parser = parserCtor();
  const doc = new Parser().parseFromString(text, 'application/xml');
  const err = (doc as unknown as { documentElement?: Element }).documentElement;
  if (!err) throw new Error('XML 解析失敗');
  const parseError = doc.getElementsByTagName('parsererror');
  if (parseError.length > 0) throw new Error(`XML 解析失敗: ${parseError[0].textContent ?? ''}`);
  return doc;
}

export function serializeXml(doc: Document): string {
  const Serializer = serializerCtor();
  const body = new Serializer().serializeToString(doc);
  const trimmed = body.replace(/^<\?xml[^>]*\?>\s*/, '');
  return XML_DECL + trimmed;
}

export function childElements(node: Element | Document, localName: string): Element[] {
  const out: Element[] = [];
  const children = node.childNodes;
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child.nodeType !== 1) continue;
    const el = child as Element;
    if ((el.localName ?? el.nodeName) === localName) out.push(el);
  }
  return out;
}

export function firstChild(node: Element, localName: string): Element | null {
  const list = childElements(node, localName);
  return list.length > 0 ? list[0] : null;
}
