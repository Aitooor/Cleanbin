import { renderSVG } from 'uqr';

export function buildShareQrSvg(url: string): string {
  return renderSVG(url, {
    ecc: 'M',
    border: 2,
    whiteColor: '#ffffff',
    blackColor: '#111111',
  });
}
