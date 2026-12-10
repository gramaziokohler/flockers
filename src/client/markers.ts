import aruco from 'js-aruco2';

const name = 'ARUCO_MIP_36h12';
let dictionary: InstanceType<typeof aruco.AR.Dictionary> | undefined;
let detector: InstanceType<typeof aruco.AR.Detector> | undefined;

export function markerSvg(id: number) {
  dictionary ??= new aruco.AR.Dictionary(name);
  // The generator adds one white module around the black square. Crop this
  // module because the display stage already supplies its own quiet margin.
  return dictionary.generateSVG(id).replace('viewBox="0 0 10 10"', 'viewBox="1 1 8 8" shape-rendering="crispEdges"');
}

export function detectMarkers(image: Parameters<InstanceType<typeof aruco.AR.Detector>['detect']>[0]) {
  detector ??= new aruco.AR.Detector({ dictionaryName: name, maxHammingDistance: 4 });
  return detector.detect(image);
}
