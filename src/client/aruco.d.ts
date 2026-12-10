declare module 'js-aruco2' {
  type Corner = { x: number; y: number };
  const aruco: {
    AR: {
      Dictionary: new (name: string) => { generateSVG(id: number): string };
      Detector: new (options: { dictionaryName: string; maxHammingDistance: number }) => {
        detect(image: { width: number; height: number; data: Uint8ClampedArray }): Array<{ id: number; corners: [Corner, Corner, Corner, Corner]; hammingDistance: number }>;
      };
    };
  };
  export default aruco;
}
