import { DOMParser, XMLSerializer } from '@xmldom/xmldom';

const g = globalThis as unknown as {
  DOMParser?: typeof DOMParser;
  XMLSerializer?: typeof XMLSerializer;
};

if (!g.DOMParser) g.DOMParser = DOMParser;
if (!g.XMLSerializer) g.XMLSerializer = XMLSerializer;
