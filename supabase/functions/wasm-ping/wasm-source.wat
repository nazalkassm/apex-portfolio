;; WebAssembly Text Format source for the add function
;; This compiles to the base64 string used in index.ts

(module
  ;; Define function type: (i32, i32) -> i32
  (func $add (param $a i32) (param $b i32) (result i32)
    ;; Get first parameter
    local.get $a
    ;; Get second parameter
    local.get $b
    ;; Add them together
    i32.add
  )
  
  ;; Export the function
  (export "add" (func $add))
)

;; To compile this to WASM:
;; 1. Install wat2wasm from WABT (WebAssembly Binary Toolkit)
;; 2. Run: wat2wasm wasm-source.wat -o add.wasm
;; 3. Convert to base64: base64 -i add.wasm -o add.wasm.base64