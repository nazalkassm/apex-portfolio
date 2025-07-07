/**
 * Sanitizes HTML content to prevent DOM exceptions
 * Removes any document-level tags and potentially problematic elements
 */
export function sanitizePortfolioContent(html: string): string {
  if (!html) return '';
  
  // First, check if the content starts with a complete HTML document
  // This is common when AI generates a full page instead of just content
  const isFullDocument = html.trim().toLowerCase().startsWith('<!doctype') || 
                        html.trim().toLowerCase().startsWith('<html');
  
  if (isFullDocument) {
    // Extract only the body content if it's a full document
    const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    if (bodyMatch && bodyMatch[1]) {
      html = bodyMatch[1];
    }
  }
  
  // Remove all document-level tags and potentially problematic elements
  return html
    // Remove DOCTYPE
    .replace(/<!DOCTYPE[^>]*>/gi, '')
    // Remove html tags and everything in between
    .replace(/<html[^>]*>[\s\S]*?<\/html>/gi, '')
    // Remove any remaining html tags
    .replace(/<\/?html[^>]*>/gi, '')
    // Remove head section completely
    .replace(/<head[^>]*>[\s\S]*?<\/head>/gi, '')
    // Remove any remaining head tags
    .replace(/<\/?head[^>]*>/gi, '')
    // Remove body tags but keep content
    .replace(/<\/?body[^>]*>/gi, '')
    // Remove meta tags
    .replace(/<meta[^>]*>/gi, '')
    // Remove link tags
    .replace(/<link[^>]*>/gi, '')
    // Remove title tags
    .replace(/<title[^>]*>[\s\S]*?<\/title>/gi, '')
    .replace(/<\/?title[^>]*>/gi, '')
    // Remove script tags and content
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<script[^>]*\/>/gi, '')
    // Remove style tags and content
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    // Remove noscript tags and content
    .replace(/<noscript[^>]*>[\s\S]*?<\/noscript>/gi, '')
    // Remove iframe tags
    .replace(/<iframe[^>]*>[\s\S]*?<\/iframe>/gi, '')
    // Remove object/embed tags
    .replace(/<object[^>]*>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[^>]*>/gi, '')
    // Trim whitespace
    .trim();
}