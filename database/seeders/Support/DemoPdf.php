<?php

namespace Database\Seeders\Support;

/**
 * Penulis PDF teks sederhana untuk data demo (CV dan surat penawaran).
 * Menghasilkan PDF 1.4 yang valid dengan font Helvetica, pembungkusan baris, dan banyak halaman,
 * sehingga berkas demo benar-benar bisa dibuka dan diunduh tanpa pustaka tambahan.
 */
class DemoPdf
{
    private const W = 595;      // A4 dalam satuan point

    private const H = 842;

    private const MARGIN = 56;

    /** @var list<string> isi stream tiap halaman */
    private array $pages = [];

    private string $current = '';

    private float $y = 0;

    public function __construct()
    {
        $this->newPage();
    }

    /** Judul besar, misalnya nama pada CV. */
    public function title(string $text): self
    {
        return $this->text($text, 20, true, 6);
    }

    /** Judul bagian dengan garis bawah tipis. */
    public function heading(string $text): self
    {
        $this->space(10);
        $this->text(strtoupper($text), 11, true, 2);
        $this->ensure(8);
        $this->current .= sprintf("0.75 w %d %.2f m %d %.2f l S\n", self::MARGIN, $this->y - 1, self::W - self::MARGIN, $this->y - 1);
        $this->y -= 8;

        return $this;
    }

    /** Paragraf biasa yang dibungkus mengikuti lebar halaman. */
    public function text(string $text, float $size = 10, bool $bold = false, float $after = 3): self
    {
        foreach ($this->wrap($text, $size, self::W - 2 * self::MARGIN) as $line) {
            $this->line($line, $size, $bold, self::MARGIN);
        }
        $this->y -= $after;

        return $this;
    }

    /** Butir daftar dengan tanda hubung dan indentasi gantung. */
    public function bullet(string $text, float $size = 10): self
    {
        $lines = $this->wrap($text, $size, self::W - 2 * self::MARGIN - 14);
        foreach ($lines as $i => $line) {
            if ($i === 0) {
                $this->line('-', $size, false, self::MARGIN + 2);
                $this->y += $size * 1.35;
            }
            $this->line($line, $size, false, self::MARGIN + 14);
        }
        $this->y -= 1;

        return $this;
    }

    /** Baris dengan teks kiri tebal dan teks kanan biasa, misalnya jabatan dan periode. */
    public function row(string $left, string $right, float $size = 10): self
    {
        $this->ensure($size * 1.35);
        $this->y -= $size * 1.35;
        $this->current .= $this->textOp($left, $size, true, self::MARGIN, $this->y);
        $rightX = self::W - self::MARGIN - $this->width($right, $size);
        $this->current .= $this->textOp($right, $size, false, $rightX, $this->y);

        return $this;
    }

    public function space(float $pt): self
    {
        $this->y -= $pt;

        return $this;
    }

    /** Hasil akhir berupa byte PDF. */
    public function output(): string
    {
        $this->pages[] = $this->current;
        $objects = [];
        $objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
        $objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
        $objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
        $kids = [];
        $next = 5;
        foreach ($this->pages as $stream) {
            $pageId = $next++;
            $contentId = $next++;
            $kids[] = "{$pageId} 0 R";
            $objects[$pageId] = sprintf('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %d %d] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents %d 0 R >>', self::W, self::H, $contentId);
            $objects[$contentId] = '<< /Length '.strlen($stream)." >>\nstream\n{$stream}endstream";
        }
        $objects[2] = '<< /Type /Pages /Kids ['.implode(' ', $kids).'] /Count '.count($kids).' >>';
        ksort($objects);

        $pdf = "%PDF-1.4\n";
        $offsets = [];
        foreach ($objects as $id => $body) {
            $offsets[$id] = strlen($pdf);
            $pdf .= "{$id} 0 obj\n{$body}\nendobj\n";
        }
        $xref = strlen($pdf);
        $count = count($objects) + 1;
        $pdf .= "xref\n0 {$count}\n0000000000 65535 f \n";
        foreach ($offsets as $offset) {
            $pdf .= sprintf("%010d 00000 n \n", $offset);
        }

        return $pdf."trailer\n<< /Size {$count} /Root 1 0 R >>\nstartxref\n{$xref}\n%%EOF\n";
    }

    private function line(string $text, float $size, bool $bold, float $x): void
    {
        $this->ensure($size * 1.35);
        $this->y -= $size * 1.35;
        $this->current .= $this->textOp($text, $size, $bold, $x, $this->y);
    }

    private function textOp(string $text, float $size, bool $bold, float $x, float $y): string
    {
        $enc = $this->encode($text);
        $enc = str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], $enc);

        return sprintf("BT /%s %.1f Tf %.2f %.2f Td (%s) Tj ET\n", $bold ? 'F2' : 'F1', $size, $x, $y, $enc);
    }

    private function ensure(float $needed): void
    {
        if ($this->y - $needed < self::MARGIN) {
            $this->pages[] = $this->current;
            $this->newPage();
        }
    }

    private function newPage(): void
    {
        $this->current = "0.11 0.16 0.22 rg 0.8 0.84 0.88 RG\n";
        $this->y = self::H - self::MARGIN;
    }

    /** @return list<string> */
    private function wrap(string $text, float $size, float $max): array
    {
        $lines = [];
        $current = '';
        foreach (preg_split('/\s+/', trim($text)) as $word) {
            $try = $current === '' ? $word : "{$current} {$word}";
            if ($current !== '' && $this->width($try, $size) > $max) {
                $lines[] = $current;
                $current = $word;
            } else {
                $current = $try;
            }
        }
        if ($current !== '') {
            $lines[] = $current;
        }

        return $lines ?: [''];
    }

    /** Perkiraan lebar teks Helvetica; cukup untuk pembungkusan baris. */
    private function width(string $text, float $size): float
    {
        $w = 0;
        foreach (str_split($this->encode($text)) as $ch) {
            $w += match (true) {
                str_contains('iljtf.,:;|!\' ', $ch) => 0.28,
                str_contains('mwMW', $ch) => 0.85,
                ctype_upper($ch) => 0.66,
                ctype_digit($ch) => 0.556,
                default => 0.52,
            };
        }

        return $w * $size;
    }

    private function encode(string $text): string
    {
        $out = @iconv('UTF-8', 'Windows-1252//TRANSLIT', $text);

        return $out === false ? preg_replace('/[^\x20-\x7E]/', '?', $text) : $out;
    }
}
