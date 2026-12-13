import DOMPurify from 'dompurify';
/** Las plantillas de impresión incluyen nombres del catálogo y de clientes. */
export function sanearImpresion(html: string): string {
    return DOMPurify.sanitize(html, {
        WHOLE_DOCUMENT: true,
        ALLOWED_TAGS: ['html', 'head', 'body', 'style', 'div', 'span', 'p', 'strong', 'b', 'i', 'h1', 'h2', 'h3', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'br', 'hr'],
        ALLOWED_ATTR: ['class', 'style', 'colspan', 'rowspan'],
    });
}
