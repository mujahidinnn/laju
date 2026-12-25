import { fitSize } from './image-compress';

describe('fitSize', () => {
  it('scales the longer side down to max', () => {
    expect(fitSize(4000, 3000, 640)).toEqual({ width: 640, height: 480 });
    expect(fitSize(3000, 4000, 640)).toEqual({ width: 480, height: 640 });
  });
  it('never upscales', () => {
    expect(fitSize(300, 200, 640)).toEqual({ width: 300, height: 200 });
  });
  it('keeps at least one pixel', () => {
    expect(fitSize(10000, 1, 640).height).toBe(1);
  });
});
