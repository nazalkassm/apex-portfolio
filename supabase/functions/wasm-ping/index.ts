import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

// Base64 encoded minimal WASM module that exports an add function
// This is a tiny WASM module (70 bytes) that adds two numbers
const WASM_BASE64 = "AGFzbQEAAAABBwFgAn9/AX8DAgEABwcBA2FkZAAACgkBBwAgACABagsAEARuYW1lAQYBAANhZGQ=";

// Decode base64 to get WASM bytes
function base64ToBytes(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

// Load and instantiate WASM module
const wasmBytes = base64ToBytes(WASM_BASE64);
const wasmModule = await WebAssembly.compile(wasmBytes);
const wasmInstance = await WebAssembly.instantiate(wasmModule);

// Get the exported add function
const { add } = wasmInstance.exports as { add: (a: number, b: number) => number };

serve(async (req) => {
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  };

  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    
    // Parse query parameters
    const a = parseInt(url.searchParams.get("a") || "0", 10);
    const b = parseInt(url.searchParams.get("b") || "0", 10);
    
    // Call WASM function
    const result = add(a, b);
    
    // Return response
    return new Response(
      JSON.stringify({
        message: "WASM ping successful!",
        wasm_enabled: true,
        calculation: {
          a,
          b,
          result,
          operation: "add"
        },
        runtime: {
          deno: Deno.version.deno,
          v8: Deno.version.v8,
          typescript: Deno.version.typescript,
        },
        timestamp: new Date().toISOString()
      }),
      {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
        status: 200,
      }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Unknown error",
        wasm_enabled: false,
      }),
      {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
        status: 500,
      }
    );
  }
});