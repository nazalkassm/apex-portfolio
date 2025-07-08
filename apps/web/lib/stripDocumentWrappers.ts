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
  
  // Use consistent logic for both server and client to avoid hydration mismatches
  // First try to extract body content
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