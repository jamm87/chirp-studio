"""Draw packaging/chirp-studio.ico: the radio mark on amber (needs Pillow)."""
import os

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))


def draw(size, over=8):
    n = size * over
    im = Image.new('RGBA', (n, n))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, n - 1, n - 1), n * 5.4 / 24, fill='#a85600')
    k = n / 24 * .74

    def x(v): return n / 24 * 3.2 + v * k
    def y(v): return n / 24 * 2.8 + v * k

    w = round(2.2 * k)

    def line(x1, y1, x2, y2):
        r = w / 2
        d.line((x(x1), y(y1), x(x2), y(y2)), 'white', w)
        for a, b in ((x1, y1), (x2, y2)):
            d.ellipse((x(a) - r, y(b) - r, x(a) + r, y(b) + r), 'white')

    line(8.5, 7.25, 8.5, 2.25)
    h = 1.1
    d.rounded_rectangle((x(5.5 - h), y(7.25 - h), x(18.5 + h), y(22.25 + h)),
                        (3 + h) * k, outline='white', width=w)
    d.rounded_rectangle((x(8.9), y(10.6), x(15.1), y(15.4)), .8 * k, 'white')
    line(9.75, 19, 14.25, 19)
    return im.resize((size, size), Image.LANCZOS)


if __name__ == '__main__':
    sizes = [256, 128, 64, 48, 32, 24, 20, 16]
    ims = [draw(s) for s in sizes]
    ims[0].save(os.path.join(HERE, 'chirp-studio.ico'),
                sizes=[(s, s) for s in sizes], append_images=ims[1:])
