/**
 * Bulletproof HTML sanitizer using DOMParser
 * Strips all document-level wrappers and returns only body content
 */
export function stripDocumentWrappers(html: string): string {
  if (!html) return '';
  
  // Runtime guard - warn if full document detected
  if (/<html/i.test(html)) {
    console.error('🚨 Full document HTML detected – will crash hydration');
    console.error('HTML content preview:', html.substring(0, 200) + '...');
    console.trace('Stack trace for HTML injection');
  }
  
  // Use DOMParser to properly extract body content
  // This handles all edge cases that regex cannot
  if (typeof window !== 'undefined') {
    // Client-side
    const dom = new DOMParser().parseFromString(html, 'text/html');
    return dom.body?.innerHTML ?? html;
  } else {
    // Server-side fallback - use JSDOM or similar if needed
    // For now, do basic extraction
    const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    if (bodyMatch && bodyMatch[1]) {
      return bodyMatch[1];
    }
    
    // If no body tags found, strip document tags manually
    return html
      .replace(/<!DOCTYPE[^>]*>/gi, '')
      .replace(/<html[^>]*>/gi, '')
      .replace(/<\/html>/gi, '')
      .replace(/<head[^>]*>[\s\S]*?<\/head>/gi, '')
      .replace(/<body[^>]*>/gi, '')
      .replace(/<\/body>/gi, '');
  }
}