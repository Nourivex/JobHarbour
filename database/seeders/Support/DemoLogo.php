<?php

namespace Database\Seeders\Support;

/**
 * Logo sederhana untuk perusahaan demo, digambar dengan GD menjadi PNG 256x256.
 * Bentuknya geometris (gelombang, layar kapal, awan, mercusuar) agar tiap perusahaan mudah dibedakan.
 */
class DemoLogo
{
    public static function available(): bool
    {
        return function_exists('imagecreatetruecolor') && function_exists('imagepng');
    }

    public static function png(string $mark, string $hex, string $bgHex = '#EAF6F8'): string
    {
        $s = 256;
        $img = imagecreatetruecolor($s, $s);
        imagesavealpha($img, true);
        imagealphablending($img, true);
        imagefill($img, 0, 0, imagecolorallocatealpha($img, 0, 0, 0, 127));

        $bg = self::color($img, $bgHex);
        self::roundedRect($img, 0, 0, $s - 1, $s - 1, 56, $bg);
        $c = self::color($img, $hex);
        $c2 = self::color($img, $hex, 60);

        match ($mark) {
            'wave' => self::wave($img, $c, $c2),
            'sail' => self::sail($img, $c, $c2),
            'cloud' => self::cloud($img, $c, $c2),
            'beacon' => self::beacon($img, $c, $c2),
            default => self::grid($img, $c, $c2),
        };

        ob_start();
        imagepng($img);
        imagedestroy($img);

        return ob_get_clean();
    }

    private static function wave($img, int $c, int $c2): void
    {
        foreach ([[150, $c2, 22], [118, $c, 26]] as [$base, $col, $amp]) {
            $pts = [];
            for ($x = 40; $x <= 216; $x += 4) {
                $pts[] = $x;
                $pts[] = (int) ($base - $amp * sin(($x - 40) / 176 * M_PI * 1.6));
            }
            for ($x = 216; $x >= 40; $x -= 4) {
                $pts[] = $x;
                $pts[] = (int) ($base + 22 - ($amp * 0.6) * sin(($x - 40) / 176 * M_PI * 1.6));
            }
            imagefilledpolygon($img, $pts, $col);
        }
    }

    private static function sail($img, int $c, int $c2): void
    {
        imagefilledpolygon($img, [128, 44, 128, 176, 56, 176], $c);
        imagefilledpolygon($img, [140, 72, 140, 176, 200, 176], $c2);
        imagefilledrectangle($img, 52, 188, 204, 200, $c);
    }

    private static function cloud($img, int $c, int $c2): void
    {
        imagefilledellipse($img, 100, 138, 96, 84, $c2);
        imagefilledellipse($img, 150, 118, 110, 104, $c);
        imagefilledrectangle($img, 60, 140, 200, 178, $c);
        imagefilledellipse($img, 64, 158, 40, 40, $c);
        imagefilledellipse($img, 196, 158, 40, 40, $c);
    }

    private static function beacon($img, int $c, int $c2): void
    {
        imagefilledpolygon($img, [108, 96, 148, 96, 160, 200, 96, 200], $c);
        imagefilledrectangle($img, 100, 76, 156, 96, $c2);
        imagefilledpolygon($img, [128, 48, 160, 76, 96, 76], $c);
        imagefilledrectangle($img, 104, 130, 152, 142, $c2);
        imagefilledrectangle($img, 100, 162, 156, 174, $c2);
    }

    private static function grid($img, int $c, int $c2): void
    {
        foreach ([[56, 56, $c], [136, 56, $c2], [56, 136, $c2], [136, 136, $c]] as [$x, $y, $col]) {
            self::roundedRect($img, $x, $y, $x + 64, $y + 64, 16, $col);
        }
    }

    private static function roundedRect($img, int $x1, int $y1, int $x2, int $y2, int $r, int $col): void
    {
        imagefilledrectangle($img, $x1 + $r, $y1, $x2 - $r, $y2, $col);
        imagefilledrectangle($img, $x1, $y1 + $r, $x2, $y2 - $r, $col);
        foreach ([[$x1 + $r, $y1 + $r], [$x2 - $r, $y1 + $r], [$x1 + $r, $y2 - $r], [$x2 - $r, $y2 - $r]] as [$cx, $cy]) {
            imagefilledellipse($img, $cx, $cy, $r * 2, $r * 2, $col);
        }
    }

    private static function color($img, string $hex, int $alpha = 0): int
    {
        [$r, $g, $b] = sscanf(ltrim($hex, '#'), '%02x%02x%02x');

        return imagecolorallocatealpha($img, $r, $g, $b, $alpha);
    }
}
