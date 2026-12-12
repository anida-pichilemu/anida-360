{
  name: 'exclude-onnx-wasm',
  generateBundle(_, bundle) {
    for (const fileName of Object.keys(bundle)) {
      if (fileName.endsWith('.wasm')) {
        delete bundle[fileName];
      }
    }
  },
},
