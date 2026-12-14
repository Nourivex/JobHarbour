<?php

namespace Database\Seeders;

use App\Models\Achievement;
use App\Models\Application;
use App\Models\ApplicationMessage;
use App\Models\ApplicationNote;
use App\Models\Company;
use App\Models\CvDocument;
use App\Models\Education;
use App\Models\Experience;
use App\Models\JobVacancy;
use App\Models\PipelineTimeline;
use App\Models\ProfileLink;
use App\Models\SavedJob;
use App\Models\User;
use App\Models\UserNotification;
use App\Services\MatchmakingService;
use Database\Seeders\Support\DemoLogo;
use Database\Seeders\Support\DemoPdf;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Data demo lengkap untuk akun di halaman masuk (budi@, recruiter@) dan pelamar demo lainnya.
 *
 * Dijalankan setelah isi dasar DatabaseSeeder. Semua data disimpan lewat model yang sama dengan aplikasi:
 * profil lengkap (pengalaman, pendidikan, sertifikat, tautan), CV PDF yang bisa diunduh, profil dan logo
 * perusahaan, lowongan dengan deskripsi lengkap, lamaran di berbagai tahap dengan skor dari MatchmakingService,
 * percakapan pelamar dan recruiter (termasuk lampiran PDF), catatan internal, serta pemberitahuan.
 * Aman dijalankan ulang: data demo milik akun-akun ini dihapus lalu dibuat lagi.
 */
class DemoShowcaseSeeder extends Seeder
{
    private const TZ = 'Asia/Jakarta';

    private MatchmakingService $match;

    /** @var array<string, User> */
    private array $recruiters = [];

    /** @var array<string, Company> */
    private array $companies = [];

    /** @var array<string, User> */
    private array $people = [];

    /** @var array<string, CvDocument> */
    private array $cvs = [];

    /** @var array<string, JobVacancy> */
    private array $jobs = [];

    public function run(): void
    {
        $this->match = app(MatchmakingService::class);

        $this->seedCompanies();
        $this->seedApplicants();
        $this->seedJobs();
        $this->seedApplications();
        $this->seedSavedJobs();
    }

    /* ================================================================== waktu */

    /** Waktu relatif terhadap sekarang agar demo selalu segar; angka negatif berarti hari ke depan. */
    private function at(int $daysAgo, string $time = '09:00'): Carbon
    {
        // Jam ditulis dalam WIB seperti yang dilihat pengguna, lalu disimpan dalam zona waktu aplikasi
        $t = now(self::TZ)->subDays($daysAgo)->setTimeFromTimeString($time)->setTimezone(config('app.timezone'));

        return $daysAgo >= 0 && $t->isFuture() ? now()->subMinutes(20) : $t;
    }

    private function iso(?Carbon $t): ?string
    {
        return $t?->toIso8601String();
    }

    private function tanggal(Carbon $t): string
    {
        return $t->copy()->setTimezone(self::TZ)->locale('id')->translatedFormat('l, j F Y');
    }

    /* ================================================================== perusahaan */

    private function seedCompanies(): void
    {
        $list = [
            'maju' => [
                'user' => ['email' => 'recruiter@jobharbour.id'],
                'company' => [
                    'name' => 'PT Teknologi Maju Bahari',
                    'industry' => 'Teknologi Informasi',
                    'size' => '201-500',
                    'founded_year' => 2012,
                    'description' => 'Perusahaan teknologi yang berfokus pada pengembangan solusi digital untuk industri logistik dan maritim di Indonesia. Produk kami dipakai operator pelabuhan, perusahaan pelayaran, dan penyedia jasa ekspedisi untuk mengelola jadwal kapal, bongkar muat, dan pelacakan kontainer.',
                    'address' => 'Jl. Pelabuhan Baru No. 12, Tegalsari',
                    'city' => 'Tegal',
                    'website' => 'https://maju-bahari.example.id',
                    'email' => 'karier@maju-bahari.example.id',
                    'phone' => '0283350012',
                ],
                'logo' => ['wave', '#1F8FA8', '#E3F4F7'],
            ],
            'pelabuhan' => [
                'user' => ['email' => 'rekrutmen@pelabuhandigital.example.id', 'name' => 'Rahmat Hidayat', 'phone' => '081390112233', 'location' => 'Tegal',
                    'bio' => 'HR Business Partner PT Pelabuhan Digital Tegal.'],
                'company' => [
                    'name' => 'PT Pelabuhan Digital Tegal',
                    'industry' => 'Teknologi Informasi',
                    'size' => '51-200',
                    'founded_year' => 2019,
                    'description' => 'Studio produk digital di Tegal yang membangun portal talenta, sistem manajemen armada, dan aplikasi layanan publik untuk pemerintah daerah dan BUMD di pesisir utara Jawa Tengah.',
                    'address' => 'Jl. Kolonel Sudiarto No. 88',
                    'city' => 'Tegal',
                    'website' => 'https://pelabuhandigital.example.id',
                    'email' => 'rekrutmen@pelabuhandigital.example.id',
                    'phone' => '0283321456',
                ],
                'logo' => ['sail', '#16A6B6', '#E6F7F8'],
            ],
            'solusindo' => [
                'user' => ['email' => 'talenta@solusindo.example.id', 'name' => 'Intan Permatasari', 'phone' => '081322446688', 'location' => 'Bandung',
                    'bio' => 'Talent Acquisition Specialist PT Digital Solusindo Nusantara.'],
                'company' => [
                    'name' => 'PT Digital Solusindo Nusantara',
                    'industry' => 'Teknologi Informasi',
                    'size' => '51-200',
                    'founded_year' => 2016,
                    'description' => 'Konsultan produk digital yang merancang dan membangun aplikasi web untuk perbankan daerah, koperasi, dan ritel. Tim desain dan frontend kami bekerja jarak jauh dari berbagai kota di Indonesia.',
                    'address' => 'Jl. Dago No. 140',
                    'city' => 'Bandung',
                    'website' => 'https://solusindo.example.id',
                    'email' => 'talenta@solusindo.example.id',
                    'phone' => '0222503311',
                ],
                'logo' => ['grid', '#6A4FD8', '#EFEBFC'],
            ],
            'samudera' => [
                'user' => ['email' => 'people@samuderacloud.example.id', 'name' => 'Yoga Prasetyo', 'phone' => '081227334455', 'location' => 'Semarang',
                    'bio' => 'People Partner PT Samudera Cloud Indonesia.'],
                'company' => [
                    'name' => 'PT Samudera Cloud Indonesia',
                    'industry' => 'Cloud dan Infrastruktur',
                    'size' => '11-50',
                    'founded_year' => 2020,
                    'description' => 'Penyedia layanan cloud terkelola dan pemantauan infrastruktur 24 jam untuk perusahaan logistik dan e-commerce di Jawa Tengah.',
                    'address' => 'Jl. Pemuda No. 51',
                    'city' => 'Semarang',
                    'website' => 'https://samuderacloud.example.id',
                    'email' => 'people@samuderacloud.example.id',
                    'phone' => '0243560077',
                ],
                'logo' => ['cloud', '#2F7BD8', '#E8F1FC'],
            ],
            'nusantara' => [
                'user' => ['email' => 'hr@nusantaralogistik.example.id', 'name' => 'Maya Puspita', 'phone' => '081575667788', 'location' => 'Semarang',
                    'bio' => 'HR Officer PT Nusantara Logistik Maritim.'],
                'company' => [
                    'name' => 'PT Nusantara Logistik Maritim',
                    'industry' => 'Logistik dan Transportasi',
                    'size' => '501-1000',
                    'founded_year' => 2008,
                    'description' => 'Operator logistik laut dengan armada kapal kargo antarpulau. Tim data kami mengolah telemetri kapal dan data operasional pelabuhan untuk perencanaan rute dan efisiensi bahan bakar.',
                    'address' => 'Jl. Coaster No. 7, Tanjung Emas',
                    'city' => 'Semarang',
                    'website' => 'https://nusantaralogistik.example.id',
                    'email' => 'hr@nusantaralogistik.example.id',
                    'phone' => '0243541200',
                ],
                'logo' => ['beacon', '#C94D1C', '#FCEEE7'],
            ],
        ];

        foreach ($list as $key => $def) {
            $user = User::where('email', $def['user']['email'])->first();
            if (! $user) {
                $user = User::create($def['user'] + ['password' => Hash::make('password123'), 'role' => 'recruiter']);
            } elseif ($key !== 'maju') {
                $user->update(array_diff_key($def['user'], ['email' => 1]));
            }
            $this->recruiters[$key] = $user;

            $company = Company::updateOrCreate(
                ['owner_id' => $user->id],
                $def['company'] + ['verification_status' => 'verified', 'verified_at' => now()->subMonths(2)]
            );
            // Logo digambar dengan ekstensi GD. Tanpa GD logo dilewati (tampil inisial) agar data demo lain tetap dibuat.
            if (DemoLogo::available()) {
                $logoPath = "company-logos/{$company->id}/logo.png";
                Storage::disk('local')->put($logoPath, DemoLogo::png(...$def['logo']));
                $company->forceFill(['logo_path' => $logoPath])->save();
            } else {
                $this->command?->warn("Ekstensi GD tidak tersedia: logo {$company->name} dilewati.");
            }
            $this->companies[$key] = $company;
        }
    }

    /* ================================================================== pelamar */

    private function seedApplicants(): void
    {
        $people = [
            'budi' => [
                'email' => 'budi@jobharbour.id',
                'user' => ['name' => 'Budi Santoso', 'phone' => '081234567890', 'location' => 'Tegal',
                    'bio' => 'Backend Developer dengan pengalaman 3 tahun membangun microservices di ekosistem PHP, Laravel, dan MariaDB. Terbiasa merancang REST API, mengoptimalkan query, dan menjalankan layanan dengan Docker.',
                    'skills' => ['PHP', 'Laravel', 'MySQL', 'REST API', 'Git', 'Docker']],
                'experiences' => [
                    ['title' => 'Backend Developer', 'company' => 'PT Kapal Digital', 'employment_type' => 'full-time', 'location' => 'Tegal', 'start_date' => '2022-01', 'is_current' => true,
                        'description' => "Mengembangkan dan memelihara layanan backend berbasis Laravel untuk sistem pemesanan tiket kapal, membangun microservices, dan mengoptimalkan performa database.\nMenyusun REST API yang dipakai aplikasi mobile dengan lebih dari 40 ribu pengguna aktif bulanan.\nMenurunkan waktu respons laporan harian dari 9 detik menjadi 1,2 detik lewat indeks dan cache query."],
                    ['title' => 'Junior Web Developer', 'company' => 'CV Sinar Media Tegal', 'employment_type' => 'full-time', 'location' => 'Tegal', 'start_date' => '2020-08', 'end_date' => '2021-12',
                        'description' => "Membangun situs profil dan sistem informasi sekolah dengan Laravel dan MySQL.\nMenangani deployment ke VPS dan pencadangan database terjadwal."],
                    ['title' => 'Magang Programmer', 'company' => 'Dinas Komunikasi dan Informatika Kota Tegal', 'employment_type' => 'internship', 'location' => 'Tegal', 'start_date' => '2019-07', 'end_date' => '2019-09',
                        'description' => 'Membuat modul rekap data kunjungan wisata berbasis PHP.'],
                ],
                'educations' => [
                    ['institution' => 'Universitas Pancasakti Tegal', 'degree' => 'S1', 'field_of_study' => 'Teknik Informatika', 'start_year' => 2016, 'end_year' => 2020, 'grade' => '3.58',
                        'description' => 'Skripsi: rancang bangun API pemesanan tiket kapal dengan arsitektur layanan terpisah.'],
                    ['institution' => 'SMK Negeri 2 Tegal', 'degree' => 'SMA/SMK', 'field_of_study' => 'Teknik Komputer dan Jaringan', 'start_year' => 2013, 'end_year' => 2016],
                ],
                'achievements' => [
                    ['kind' => 'certification', 'title' => 'Docker Certified Associate', 'issuer' => 'Mirantis', 'date' => '2023-05'],
                    ['kind' => 'certification', 'title' => 'Menjadi Back-End Developer Expert', 'issuer' => 'Dicoding Indonesia', 'date' => '2022-09'],
                    ['kind' => 'project', 'title' => 'Sistem Antrean Kapal Penyeberangan', 'date' => '2023-11',
                        'description' => 'Layanan antrean dan pembayaran tiket penyeberangan berbasis Laravel, Redis, dan RabbitMQ.'],
                ],
                'links' => [
                    ['label' => 'linkedin', 'url' => 'https://www.linkedin.com/in/budisantoso-demo'],
                    ['label' => 'github', 'url' => 'https://github.com/budisantoso-demo'],
                    ['label' => 'portfolio', 'url' => 'https://budisantoso-demo.example.com'],
                ],
            ],
            'dewi' => [
                'email' => 'dewi@jobharbour.id',
                'user' => ['name' => 'Dewi Lestari', 'phone' => '085711223344', 'location' => 'Tegal',
                    'bio' => 'Fullstack Web Developer lulusan Informatika dengan pengalaman membangun aplikasi Laravel dan React untuk UMKM dan instansi daerah. Tertarik pada Cloud dan DevOps, terbiasa bekerja dengan Git, Docker, dan CI/CD.',
                    'skills' => ['PHP', 'Laravel', 'JavaScript', 'React', 'MySQL', 'Git', 'Docker', 'REST API', 'Tailwind CSS', 'Linux', 'CI/CD', 'PostgreSQL']],
                'experiences' => [
                    ['title' => 'Fullstack Web Developer', 'company' => 'CV Bahari Digital Solusi', 'employment_type' => 'full-time', 'location' => 'Tegal', 'start_date' => '2025-03', 'is_current' => true,
                        'description' => "Mengembangkan sistem kasir dan inventori berbasis Laravel dan React untuk 12 toko mitra.\nMenyusun REST API dan dokumentasi OpenAPI untuk aplikasi mobile.\nMemindahkan deployment ke Docker dan GitHub Actions sehingga rilis lebih cepat dan konsisten."],
                    ['title' => 'Web Developer Intern', 'company' => 'Dinas Komunikasi dan Informatika Kota Tegal', 'employment_type' => 'internship', 'location' => 'Tegal', 'start_date' => '2024-07', 'end_date' => '2024-12',
                        'description' => "Membangun modul layanan pengaduan masyarakat dengan Laravel dan MySQL.\nMembuat dasbor rekap pengaduan per kecamatan."],
                    ['title' => 'Ketua Divisi Pengembangan Web', 'company' => 'Himpunan Mahasiswa Informatika', 'employment_type' => 'organization', 'location' => 'Tegal', 'start_date' => '2023-02', 'end_date' => '2024-01',
                        'description' => 'Memimpin 6 anggota membangun situs himpunan dan sistem pendaftaran acara.'],
                ],
                'educations' => [
                    ['institution' => 'Universitas Pancasakti Tegal', 'degree' => 'S1', 'field_of_study' => 'Teknik Informatika', 'start_year' => 2021, 'end_year' => 2025, 'grade' => '3.62',
                        'description' => 'Tugas akhir: sistem rekomendasi lowongan kerja berbasis kecocokan keahlian.'],
                    ['institution' => 'SMK Negeri 1 Tegal', 'degree' => 'SMA/SMK', 'field_of_study' => 'Rekayasa Perangkat Lunak', 'start_year' => 2018, 'end_year' => 2021],
                ],
                'achievements' => [
                    ['kind' => 'certification', 'title' => 'AWS Certified Cloud Practitioner', 'issuer' => 'Amazon Web Services', 'date' => '2025-08'],
                    ['kind' => 'certification', 'title' => 'Belajar Membuat Aplikasi Back-End untuk Pemula', 'issuer' => 'Dicoding Indonesia', 'date' => '2024-05'],
                    ['kind' => 'award', 'title' => 'Juara 2 Lomba Pengembangan Web Tingkat Provinsi', 'issuer' => 'Dinas Pendidikan Jawa Tengah', 'date' => '2023-10'],
                    ['kind' => 'project', 'title' => 'Aplikasi Antrean Puskesmas', 'date' => '2024-03',
                        'description' => 'Aplikasi antrean daring dengan Laravel, notifikasi WhatsApp, dan tampilan layar antrean.'],
                ],
                'links' => [
                    ['label' => 'linkedin', 'url' => 'https://www.linkedin.com/in/dewilestari-demo'],
                    ['label' => 'github', 'url' => 'https://github.com/dewilestari-demo'],
                    ['label' => 'portfolio', 'url' => 'https://dewilestari-demo.example.com'],
                ],
            ],
            'andi' => [
                'email' => 'andi@jobharbour.id',
                'user' => ['name' => 'Andi Pratama', 'phone' => '081377889900', 'location' => 'Bandung',
                    'bio' => 'Frontend dan UI Engineer yang fokus pada design system, aksesibilitas, dan performa antarmuka. Empat tahun membangun aplikasi React dan TypeScript untuk produk perbankan dan ritel.',
                    'skills' => ['React', 'JavaScript', 'TypeScript', 'Tailwind CSS', 'Next.js', 'Figma', 'Git', 'Jest']],
                'experiences' => [
                    ['title' => 'Frontend Engineer', 'company' => 'PT Kreasi Ritel Indonesia', 'employment_type' => 'full-time', 'location' => 'Bandung', 'start_date' => '2023-04', 'is_current' => true,
                        'description' => "Memimpin pembangunan design system berbasis React dan Tailwind CSS yang dipakai 5 tim produk.\nMenaikkan skor Lighthouse halaman katalog dari 54 menjadi 92 lewat code splitting dan optimasi gambar.\nMenulis pengujian komponen dengan Jest dan Testing Library."],
                    ['title' => 'Frontend Developer', 'company' => 'PT Aplikasi Kita Bersama', 'employment_type' => 'full-time', 'location' => 'Bandung', 'start_date' => '2021-02', 'end_date' => '2023-03',
                        'description' => 'Membangun dasbor internal dengan React dan TypeScript serta menghubungkannya ke REST API.'],
                ],
                'educations' => [
                    ['institution' => 'Universitas Komputer Indonesia', 'degree' => 'S1', 'field_of_study' => 'Sistem Informasi', 'start_year' => 2016, 'end_year' => 2020, 'grade' => '3.47'],
                ],
                'achievements' => [
                    ['kind' => 'certification', 'title' => 'Meta Front-End Developer Professional Certificate', 'issuer' => 'Meta', 'date' => '2022-11'],
                    ['kind' => 'project', 'title' => 'Harbour UI Kit', 'date' => '2024-06', 'description' => 'Kumpulan 40 komponen React aksesibel dengan dokumentasi Storybook.'],
                ],
                'links' => [
                    ['label' => 'github', 'url' => 'https://github.com/andipratama-demo'],
                    ['label' => 'portfolio', 'url' => 'https://andipratama-demo.example.com'],
                ],
            ],
            'siti' => [
                'email' => 'siti@jobharbour.id',
                'user' => ['name' => 'Siti Nurhaliza', 'phone' => '081298765432', 'location' => 'Semarang',
                    'bio' => 'Software Engineer spesialis Python, data engineering, dan infrastruktur cloud. Berpengalaman mengelola cluster Kubernetes dan pipeline ETL untuk data operasional.',
                    'skills' => ['Python', 'Django', 'PostgreSQL', 'Docker', 'Kubernetes', 'SQL', 'Linux', 'Terraform']],
                'experiences' => [
                    ['title' => 'Data Platform Engineer', 'company' => 'PT Arus Data Semarang', 'employment_type' => 'full-time', 'location' => 'Semarang', 'start_date' => '2022-06', 'is_current' => true,
                        'description' => "Mengelola cluster Kubernetes untuk 30 layanan data dengan Terraform dan Helm.\nMembangun pipeline ETL Python yang memproses 8 juta baris data per hari ke PostgreSQL."],
                    ['title' => 'Backend Developer', 'company' => 'Startup Agritech Jateng', 'employment_type' => 'contract', 'location' => 'Semarang', 'start_date' => '2021-01', 'end_date' => '2022-05',
                        'description' => 'Membangun API Django untuk pencatatan hasil panen dan harga pasar.'],
                ],
                'educations' => [
                    ['institution' => 'Universitas Diponegoro', 'degree' => 'S1', 'field_of_study' => 'Teknik Komputer', 'start_year' => 2016, 'end_year' => 2020, 'grade' => '3.71'],
                ],
                'achievements' => [
                    ['kind' => 'certification', 'title' => 'Certified Kubernetes Administrator', 'issuer' => 'The Linux Foundation', 'date' => '2024-02'],
                    ['kind' => 'certification', 'title' => 'Google Cloud Associate Cloud Engineer', 'issuer' => 'Google Cloud', 'date' => '2023-07'],
                ],
                'links' => [
                    ['label' => 'linkedin', 'url' => 'https://www.linkedin.com/in/sitinurhaliza-demo'],
                    ['label' => 'github', 'url' => 'https://github.com/sitinurhaliza-demo'],
                ],
            ],
            'nadia' => [
                'email' => 'nadia@jobharbour.id',
                'user' => ['name' => 'Nadia Putri Rahma', 'phone' => '085640112233', 'location' => 'Pemalang',
                    'bio' => 'Frontend Developer yang senang mengubah desain Figma menjadi antarmuka React yang rapi dan responsif.',
                    'skills' => ['React', 'JavaScript', 'TypeScript', 'Tailwind CSS', 'Figma', 'Git']],
                'experiences' => [
                    ['title' => 'Frontend Developer', 'company' => 'PT Media Pesisir Kreatif', 'employment_type' => 'full-time', 'location' => 'Pemalang', 'start_date' => '2023-09', 'is_current' => true,
                        'description' => 'Membangun portal berita dan dasbor iklan dengan React, TypeScript, dan Tailwind CSS.'],
                ],
                'educations' => [
                    ['institution' => 'Universitas Muhammadiyah Purwokerto', 'degree' => 'S1', 'field_of_study' => 'Informatika', 'start_year' => 2019, 'end_year' => 2023, 'grade' => '3.55'],
                ],
                'achievements' => [
                    ['kind' => 'certification', 'title' => 'Belajar Membuat Front-End Web untuk Pemula', 'issuer' => 'Dicoding Indonesia', 'date' => '2023-03'],
                ],
                'links' => [['label' => 'portfolio', 'url' => 'https://nadiaputri-demo.example.com']],
            ],
            'rizky' => [
                'email' => 'rizky@jobharbour.id',
                'user' => ['name' => 'Rizky Ramadhan', 'phone' => '082134455667', 'location' => 'Brebes',
                    'bio' => 'Lulusan baru Informatika yang sedang membangun karier sebagai backend developer PHP.',
                    'skills' => ['PHP', 'MySQL', 'JavaScript', 'HTML', 'CSS', 'Git', 'Docker']],
                'experiences' => [
                    ['title' => 'Web Developer Intern', 'company' => 'CV Brebes Kreatif', 'employment_type' => 'internship', 'location' => 'Brebes', 'start_date' => '2025-02', 'end_date' => '2025-07',
                        'description' => 'Membantu membangun sistem pencatatan penjualan bawang merah dengan PHP dan MySQL.'],
                ],
                'educations' => [
                    ['institution' => 'Politeknik Harapan Bersama', 'degree' => 'D3', 'field_of_study' => 'Teknik Komputer', 'start_year' => 2022, 'end_year' => 2025, 'grade' => '3.40'],
                ],
                'achievements' => [],
                'links' => [['label' => 'github', 'url' => 'https://github.com/rizkyramadhan-demo']],
            ],
        ];

        foreach ($people as $key => $def) {
            $user = User::where('email', $def['email'])->first();
            if (! $user) {
                $user = User::create(['email' => $def['email'], 'password' => Hash::make('password123'), 'role' => 'applicant'] + $def['user']);
            } else {
                $user->update($def['user']);
            }
            $this->people[$key] = $user;

            Experience::where('user_id', $user->id)->delete();
            Education::where('user_id', $user->id)->delete();
            ProfileLink::where('user_id', $user->id)->delete();
            Achievement::where('user_id', $user->id)->delete();
            foreach ($def['experiences'] as $row) {
                Experience::create($row + ['user_id' => $user->id, 'is_current' => false, 'end_date' => null]);
            }
            foreach ($def['educations'] as $row) {
                Education::create($row + ['user_id' => $user->id]);
            }
            foreach ($def['achievements'] as $row) {
                Achievement::create($row + ['user_id' => $user->id]);
            }
            foreach ($def['links'] as $row) {
                ProfileLink::create($row + ['user_id' => $user->id]);
            }

            // CV ATS dibuat dari isi profil di atas dan disimpan seperti unggahan dari halaman Profil
            CvDocument::where('user_id', $user->id)->get()->each->delete();
            $bytes = $this->cvPdf($user, $def);
            $path = "cv_documents/{$user->id}/".Str::random(40).'.pdf';
            Storage::disk(CvDocument::DISK)->put($path, $bytes);
            $doc = CvDocument::create(['user_id' => $user->id, 'name' => 'CV_'.str_replace(' ', '_', $user->name).'.pdf', 'path' => $path, 'size' => strlen($bytes)]);
            $doc->forceFill(['created_at' => now()->subDays(45), 'updated_at' => now()->subDays(45)])->save();
            $this->cvs[$key] = $doc;
        }
    }

    private function cvPdf(User $user, array $def): string
    {
        $months = ['01' => 'Jan', '02' => 'Feb', '03' => 'Mar', '04' => 'Apr', '05' => 'Mei', '06' => 'Jun', '07' => 'Jul', '08' => 'Agu', '09' => 'Sep', '10' => 'Okt', '11' => 'Nov', '12' => 'Des'];
        $month = fn (?string $ym) => $ym ? $months[substr($ym, 5, 2)].' '.substr($ym, 0, 4) : 'Sekarang';

        $pdf = (new DemoPdf)->title($user->name)
            ->text(implode('  |  ', array_filter([$user->location, $user->email, $user->phone])), 9.5, false, 2)
            ->text(implode('  |  ', array_map(fn ($l) => $l['url'], $def['links'])), 9, false, 4)
            ->heading('Ringkasan')->text($user->bio)
            ->heading('Keahlian')->text(implode(', ', $user->skills ?? []));

        $pdf->heading('Pengalaman');
        foreach ($def['experiences'] as $e) {
            $pdf->row($e['title'].' - '.$e['company'], $month($e['start_date']).' sampai '.(! empty($e['is_current']) ? 'Sekarang' : $month($e['end_date'] ?? null)));
            foreach (explode("\n", $e['description'] ?? '') as $line) {
                if (trim($line) !== '') {
                    $pdf->bullet($line);
                }
            }
            $pdf->space(3);
        }

        $pdf->heading('Pendidikan');
        foreach ($def['educations'] as $e) {
            $pdf->row($e['institution'], $e['start_year'].' sampai '.$e['end_year']);
            $pdf->text($e['degree'].' '.($e['field_of_study'] ?? '').(! empty($e['grade']) ? ', IPK '.$e['grade'] : ''), 10, false, 4);
        }

        if ($def['achievements']) {
            $pdf->heading('Sertifikat dan Prestasi');
            foreach ($def['achievements'] as $a) {
                $pdf->bullet($a['title'].(! empty($a['issuer']) ? ', '.$a['issuer'] : '').(! empty($a['date']) ? ' ('.$month($a['date']).')' : ''));
            }
        }

        return $pdf->output();
    }

    /* ================================================================== lowongan */

    private function seedJobs(): void
    {
        $defs = [
            'backend' => [
                'title' => 'Senior Backend Engineer (Microservices)', 'owner' => 'maju',
                'location' => 'Tegal', 'employment_type' => 'full-time', 'salary_min' => 12000000, 'salary_max' => 18000000, 'quota' => 2, 'filled' => 0,
                'published' => 42, 'expires' => 18,
                'requirements' => [
                    ['skill' => 'PHP', 'level' => 'required', 'weight' => 3],
                    ['skill' => 'Laravel', 'level' => 'required', 'weight' => 3],
                    ['skill' => 'REST API', 'level' => 'important', 'weight' => 2],
                    ['skill' => 'MySQL', 'level' => 'important', 'weight' => 2],
                    ['skill' => 'Docker', 'level' => 'nice_to_have', 'weight' => 1],
                    ['skill' => 'Redis', 'level' => 'nice_to_have', 'weight' => 1],
                    ['skill' => 'CI/CD', 'level' => 'nice_to_have', 'weight' => 1],
                ],
                'description' => "Kami mencari Senior Backend Engineer yang berpengalaman membangun dan mengembangkan sistem backend berskala besar berbasis microservices. Kamu akan berperan penting dalam merancang arsitektur, mengembangkan layanan, dan memastikan performa, keamanan, serta keandalan sistem di lingkungan produksi.\n\nTanggung Jawab:\n- Merancang, mengembangkan, dan memelihara layanan backend berbasis microservices.\n- Membangun dan mengelola RESTful API serta integrasi antar layanan.\n- Melakukan optimasi performa, skalabilitas, dan keamanan sistem.\n- Berkolaborasi dengan tim frontend, DevOps, dan product untuk pengembangan fitur.\n- Melakukan code review dan memastikan kualitas kode sesuai standar tim.\n\nKualifikasi:\n- Minimal 3 tahun pengalaman sebagai Backend Engineer.\n- Menguasai PHP (Laravel) atau bahasa backend lain seperti Go, Node.js, atau Python.\n- Memahami konsep microservices, REST API, dan arsitektur sistem terdistribusi.\n- Berpengalaman menggunakan database relasional (MySQL atau PostgreSQL).\n- Memahami containerization (Docker) dan CI/CD menjadi nilai tambah.\n- Mampu bekerja dalam tim, proaktif, dan memiliki kemampuan problem solving yang baik.\n\nBenefit:\n- BPJS Kesehatan dan Ketenagakerjaan serta asuransi swasta.\n- Kerja hybrid, tiga hari di kantor Tegal.\n- Anggaran pelatihan dan sertifikasi tahunan.",
            ],
            'frontend_maju' => [
                'title' => 'Frontend Engineer (React & TypeScript)', 'owner' => 'maju',
                'location' => 'Tegal', 'employment_type' => 'full-time', 'salary_min' => 9000000, 'salary_max' => 14000000, 'quota' => 2, 'filled' => 0,
                'published' => 20, 'expires' => 25,
                'requirements' => [
                    ['skill' => 'React', 'level' => 'required', 'weight' => 3],
                    ['skill' => 'TypeScript', 'level' => 'required', 'weight' => 3],
                    ['skill' => 'Tailwind CSS', 'level' => 'important', 'weight' => 2],
                    ['skill' => 'REST API', 'level' => 'important', 'weight' => 2],
                    ['skill' => 'Jest', 'level' => 'nice_to_have', 'weight' => 1],
                ],
                'description' => "Bergabunglah dengan tim produk yang membangun dasbor operasional pelabuhan dan pelacakan kontainer yang dipakai ratusan petugas setiap hari.\n\nTanggung Jawab:\n- Membangun antarmuka dasbor dengan React, TypeScript, dan Tailwind CSS.\n- Menghubungkan antarmuka dengan REST API dan menangani status muat, kosong, dan galat.\n- Menjaga aksesibilitas dan performa halaman di perangkat lapangan.\n- Menulis pengujian komponen dan ikut code review.\n\nKualifikasi:\n- Minimal 2 tahun pengalaman membangun aplikasi React.\n- Terbiasa dengan TypeScript dan manajemen state.\n- Memahami prinsip aksesibilitas web.\n- Pengalaman dengan Jest atau Testing Library menjadi nilai tambah.",
            ],
            'devops_maju' => [
                'title' => 'DevOps Engineer (Docker & Kubernetes)', 'owner' => 'maju',
                'location' => 'Tegal', 'employment_type' => 'full-time', 'salary_min' => 13000000, 'salary_max' => 19000000, 'quota' => 1, 'filled' => 0,
                'published' => 12, 'expires' => 33,
                'requirements' => [
                    ['skill' => 'Docker', 'level' => 'required', 'weight' => 3],
                    ['skill' => 'Kubernetes', 'level' => 'required', 'weight' => 3],
                    ['skill' => 'Linux', 'level' => 'important', 'weight' => 2],
                    ['skill' => 'CI/CD', 'level' => 'important', 'weight' => 2],
                    ['skill' => 'Terraform', 'level' => 'nice_to_have', 'weight' => 1],
                ],
                'description' => "Kami sedang memindahkan seluruh layanan pelacakan kontainer ke Kubernetes dan membutuhkan engineer yang ikut merancang platform deployment kami.\n\nTanggung Jawab:\n- Mengelola cluster Kubernetes produksi dan staging.\n- Membangun pipeline CI/CD untuk 20 layanan backend dan frontend.\n- Menyusun pemantauan, peringatan, dan prosedur pemulihan insiden.\n- Mengotomasi infrastruktur dengan Terraform.\n\nKualifikasi:\n- Minimal 2 tahun pengalaman mengelola Docker dan Kubernetes.\n- Terbiasa dengan administrasi Linux dan jaringan dasar.\n- Pengalaman dengan Terraform atau Ansible menjadi nilai tambah.\n- Bersedia ikut jadwal siaga bergilir.",
            ],
            'frontend_solusindo' => [
                'title' => 'Frontend React & Design System Specialist', 'owner' => 'solusindo',
                'location' => 'Bandung', 'employment_type' => 'remote', 'salary_min' => 10000000, 'salary_max' => 15000000, 'quota' => 2, 'filled' => 0,
                'published' => 30, 'expires' => 15,
                'requirements' => [
                    ['skill' => 'React', 'level' => 'required', 'weight' => 3],
                    ['skill' => 'JavaScript', 'level' => 'required', 'weight' => 3],
                    ['skill' => 'Tailwind CSS', 'level' => 'important', 'weight' => 2],
                    ['skill' => 'TypeScript', 'level' => 'nice_to_have', 'weight' => 1],
                    ['skill' => 'Figma', 'level' => 'nice_to_have', 'weight' => 1],
                ],
                'description' => "Kami membangun design system untuk aplikasi perbankan daerah dan mencari spesialis frontend yang peduli pada konsistensi dan aksesibilitas.\n\nTanggung Jawab:\n- Membangun dan mendokumentasikan komponen design system di React.\n- Bekerja sama dengan desainer untuk menerjemahkan token desain dari Figma.\n- Mengintegrasikan komponen dengan REST API klien.\n\nKualifikasi:\n- Minimal 3 tahun pengalaman frontend dengan React.\n- Menguasai Tailwind CSS dan CSS modern.\n- Pengalaman membangun design system menjadi nilai tambah.\n\nBenefit:\n- Kerja penuh jarak jauh dengan tunjangan internet.\n- Laptop kerja dan anggaran perlengkapan.",
            ],
            'devops_samudera' => [
                'title' => 'Cloud & DevOps Reliability Engineer', 'owner' => 'samudera',
                'location' => 'Semarang', 'employment_type' => 'full-time', 'salary_min' => 14000000, 'salary_max' => 21000000, 'quota' => 2, 'filled' => 0,
                'published' => 26, 'expires' => 10,
                'requirements' => [
                    ['skill' => 'Docker', 'level' => 'required', 'weight' => 3],
                    ['skill' => 'Kubernetes', 'level' => 'required', 'weight' => 3],
                    ['skill' => 'Linux', 'level' => 'important', 'weight' => 2],
                    ['skill' => 'Python', 'level' => 'nice_to_have', 'weight' => 1],
                    ['skill' => 'PostgreSQL', 'level' => 'nice_to_have', 'weight' => 1],
                ],
                'description' => "Kami mengelola infrastruktur cloud untuk klien logistik dan e-commerce dengan target ketersediaan 99,9 persen.\n\nTanggung Jawab:\n- Mengelola pipeline CI/CD dan orkestrasi kontainer Docker dan Kubernetes.\n- Memantau infrastruktur terdistribusi dan menangani insiden 24/7 secara bergilir.\n- Menulis skrip otomasi dengan Python.\n\nKualifikasi:\n- Minimal 3 tahun pengalaman sebagai DevOps atau SRE.\n- Menguasai Kubernetes dan administrasi Linux.\n- Sertifikasi CKA atau sertifikasi cloud menjadi nilai tambah.",
            ],
            'fullstack' => [
                'title' => 'Fullstack Laravel & React Developer', 'owner' => 'pelabuhan',
                'location' => 'Tegal', 'employment_type' => 'contract', 'salary_min' => 8500000, 'salary_max' => 12500000, 'quota' => 4, 'filled' => 1,
                'published' => 40, 'expires' => 20,
                'requirements' => [
                    ['skill' => 'PHP', 'level' => 'required', 'weight' => 3],
                    ['skill' => 'Laravel', 'level' => 'required', 'weight' => 3],
                    ['skill' => 'React', 'level' => 'important', 'weight' => 2],
                    ['skill' => 'MySQL', 'level' => 'important', 'weight' => 2],
                    ['skill' => 'Git', 'level' => 'nice_to_have', 'weight' => 1],
                ],
                'description' => "Kontrak 12 bulan untuk membangun portal talenta dan sistem manajemen armada pemerintah daerah, dari backend API sampai antarmuka pengguna.\n\nTanggung Jawab:\n- Membangun REST API dengan Laravel dan MySQL.\n- Membangun antarmuka interaktif dengan React.\n- Menulis dokumentasi API dan pengujian otomatis.\n- Mendampingi uji coba pengguna di kantor dinas.\n\nKualifikasi:\n- Minimal 1 tahun pengalaman dengan Laravel dan React.\n- Terbiasa menggunakan Git dalam tim.\n- Berdomisili atau bersedia bekerja di Tegal.\n\nBenefit:\n- Peluang perpanjangan kontrak atau diangkat karyawan tetap.\n- BPJS Kesehatan dan Ketenagakerjaan.",
            ],
            'data' => [
                'title' => 'Data & Analytics Engineer (Internship)', 'owner' => 'nusantara',
                'location' => 'Semarang', 'employment_type' => 'internship', 'salary_min' => 4500000, 'salary_max' => 6500000, 'quota' => 5, 'filled' => 0,
                'published' => 15, 'expires' => 45,
                'requirements' => [
                    ['skill' => 'Python', 'level' => 'required', 'weight' => 3],
                    ['skill' => 'SQL', 'level' => 'required', 'weight' => 3],
                    ['skill' => 'PostgreSQL', 'level' => 'important', 'weight' => 2],
                    ['skill' => 'Docker', 'level' => 'nice_to_have', 'weight' => 1],
                ],
                'description' => "Program magang enam bulan untuk mengolah data telemetri kapal dan data operasional pelabuhan.\n\nTanggung Jawab:\n- Menyusun pipeline ETL dengan Python dan SQL.\n- Membuat visualisasi metrik operasional untuk tim armada.\n- Mendokumentasikan sumber data dan kualitas data.\n\nKualifikasi:\n- Mahasiswa tingkat akhir atau lulusan baru Informatika, Statistika, atau bidang terkait.\n- Memahami Python dan SQL.\n- Pengalaman dengan PostgreSQL atau Docker menjadi nilai tambah.",
            ],
        ];

        foreach ($defs as $key => $d) {
            $owner = $this->recruiters[$d['owner']];
            $company = $this->companies[$d['owner']]->name;
            // Lowongan dasar dari DatabaseSeeder dicari lewat judul; lowongan baru dibuat
            $job = JobVacancy::where('title', $d['title'])->where('source_type', 'direct')->first() ?? new JobVacancy(['title' => $d['title']]);
            $job->fill([
                'company' => $company,
                'description' => $d['description'],
                'location' => $d['location'],
                'employment_type' => $d['employment_type'],
                'salary_min' => $d['salary_min'],
                'salary_max' => $d['salary_max'],
                'quota' => $d['quota'],
                'filled' => $d['filled'],
                'requirements' => $d['requirements'],
                'status' => 'open',
                'posted_by' => $owner->id,
                'published_at' => $this->at($d['published']),
                'expires_at' => $this->at(-$d['expires'], '23:59'),
            ]);
            $job->save();
            $job->forceFill(['created_at' => $this->at($d['published'])])->saveQuietly();
            $this->jobs[$key] = $job->fresh();
        }
    }

    /* ================================================================== lamaran */

    private function seedApplications(): void
    {
        $maju = $this->recruiters['maju'];
        $kantor = $this->companies['maju']->address.', '.$this->companies['maju']->city;

        // ---- Budi: Senior Backend, tahap penawaran (sesuai acuan Pesan) ----
        $offerDeadline = $this->at(-3, '17:00');
        $interviewBudi = $this->at(27, '10:00');
        $app = $this->apply('budi', 'backend', 38, 'Saya Backend Developer dengan pengalaman 3 tahun membangun microservices Laravel untuk sistem pemesanan tiket kapal. Pengalaman mengoptimalkan query dan menjalankan layanan dengan Docker sejalan dengan kebutuhan tim Maju Bahari.', [
            ['screening', 'passed', 38, 37, null],
            ['assessment', 'passed', 37, 31, 'Tes live coding REST API dan optimasi query selesai dengan skor 88/100.'],
            ['interview', 'passed', 31, 26, 'Wawancara teknis bersama Lead Architect dan HR Manager berjalan baik.', ['datetime' => $this->iso($interviewBudi), 'type' => 'online', 'meeting_url' => 'https://meet.google.com/mjb-budi-int', 'interviewer' => 'Fahren Andrean dan Lead Architect']],
            ['offering', 'in_progress', 6, null, 'Draf surat penawaran sudah dikirim lewat Pesan. Mohon konfirmasi paling lambat '.$this->tanggal($offerDeadline).'.'],
        ], 'offering');
        $this->thread($app, $maju, [
            ['r', 37, '10:05', 'general', "Halo Budi,\n\nTerima kasih sudah melamar posisi Senior Backend Engineer. Berkasmu lolos seleksi awal. Tahap berikutnya adalah tes live coding 60 menit membangun endpoint REST API sederhana dengan Laravel.\n\nTes bisa dikerjakan kapan saja dalam 3 hari ke depan. Tautan tes kami kirim begitu kamu siap.", true],
            ['a', 37, '11:20', 'question', 'Terima kasih, Pak. Apakah selama tes saya boleh membuka dokumentasi resmi Laravel?', true],
            ['r', 37, '13:02', 'general', 'Boleh, dokumentasi resmi dan catatan pribadi silakan dipakai. Yang tidak diperbolehkan hanya bantuan orang lain. Semoga lancar.', true],
            ['r', 30, '09:15', 'interview', "Selamat, Budi. Kamu lolos tes teknis dengan skor 88/100.\n\nKami mengundangmu wawancara teknis pada ".$this->tanggal($interviewBudi)." pukul 10.00 WIB lewat Google Meet bersama Lead Architect dan HR Manager. Durasi sekitar 60 menit.", true],
            ['a', 30, '09:48', 'general', 'Terima kasih, saya konfirmasi hadir sesuai jadwal.', true],
            ['r', 6, '10:24', 'offer', "Halo Budi,\n\nTerima kasih telah mengikuti proses interview. Bersama ini kami informasikan bahwa Anda dinyatakan lolos ke tahap penawaran kerja.\n\nTerlampir draf surat penawaran (offering letter) untuk Anda tinjau.", true, $this->offerLetter('Budi Santoso', 'Senior Backend Engineer', 15500000, $this->at(-21), $offerDeadline, 'Draft_Offering_Letter.pdf')],
            ['a', 6, '11:07', 'general', 'Terima kasih atas informasinya. Saya sudah menerima dan akan meninjau dokumen penawaran tersebut. Apakah ada batas waktu untuk konfirmasi?', true],
            ['r', 1, '11:20', 'general', 'Baik, Budi. Mohon konfirmasi paling lambat '.$this->tanggal($offerDeadline).'. Jika ada pertanyaan terkait isi penawaran, silakan sampaikan di sini, ya. Terima kasih.', false],
        ]);
        $this->note($app, $maju, 30, 'Live coding rapi, struktur service dan repository jelas. Perlu ditanya pengalaman Redis saat wawancara.');
        $this->note($app, $maju, 26, 'Wawancara: komunikasi baik, paham desain API dan transaksi database. Disetujui Lead Architect untuk penawaran Rp15,5 juta.');
        $this->notify('budi', 'application.assessment', 'Lamaranmu lanjut ke tahap Assessment', $app, 37, true);
        $this->notify('budi', 'application.interview', 'Kamu diundang wawancara', $app, 30, true, $interviewBudi);
        $this->notify('budi', 'application.offering', 'Kamu menerima penawaran kerja', $app, 6, true);
        $this->notify('budi', 'message.new', 'Pesan baru dari Tim Rekrutmen PT Teknologi Maju Bahari', $app, 1, false, null, 'pesan');

        // ---- Budi: Fullstack, seleksi berkas ----
        $app = $this->apply('budi', 'fullstack', 9, 'Sangat tertarik bergabung di proyek portal talenta PT Pelabuhan Digital Tegal. Saya terbiasa membangun REST API Laravel dan sedang memperdalam React.', [
            ['screening', 'auto', 9, 9, null],
        ], 'screening');
        $this->thread($app, $this->recruiters['pelabuhan'], [
            ['r', 8, '14:10', 'general', 'Halo Budi, terima kasih sudah melamar. Berkasmu sedang kami tinjau bersama user. Kabar tahap berikutnya kami sampaikan paling lambat 5 hari kerja.', true],
        ]);

        // ---- Dewi: Fullstack, diterima ----
        $startDewi = $this->at(-6, '08:00');
        $app = $this->apply('dewi', 'fullstack', 34, 'Seluruh kualifikasi PHP, Laravel, React, MySQL, dan Git sesuai dengan pengalaman proyek saya membangun sistem kasir dan layanan pengaduan.', [
            ['screening', 'passed', 34, 33, null],
            ['assessment', 'passed', 33, 27, 'Take-home test fullstack selesai tepat waktu dengan hasil sangat baik.'],
            ['interview', 'passed', 27, 20, 'Komunikasi dan penguasaan teknis sangat baik.', ['datetime' => $this->iso($this->at(21, '13:00')), 'type' => 'offline', 'meeting_url' => 'Kantor PT Pelabuhan Digital Tegal, Jl. Kolonel Sudiarto No. 88', 'interviewer' => 'Rahmat Hidayat dan Tech Lead']],
            ['offering', 'passed', 12, 4, 'Penawaran diterima. Hari pertama kerja '.$this->tanggal($startDewi).' pukul 08.00.'],
        ], 'offering');
        $this->thread($app, $this->recruiters['pelabuhan'], [
            ['r', 12, '10:00', 'offer', "Halo Dewi,\n\nSelamat, kamu dinyatakan lolos seluruh tahapan seleksi. Terlampir surat penawaran kontrak 12 bulan untuk posisi Fullstack Laravel & React Developer.", true, $this->offerLetter('Dewi Lestari', 'Fullstack Laravel & React Developer', 11000000, $startDewi, $this->at(5), 'Surat_Penawaran_Dewi_Lestari.pdf', 'PT Pelabuhan Digital Tegal', 'Rahmat Hidayat')],
            ['a', 11, '19:30', 'general', 'Terima kasih banyak, Pak Rahmat. Saya sudah membaca surat penawarannya dan menerima tawaran ini.', true],
            ['r', 4, '09:12', 'general', "Selamat bergabung, Dewi. Hari pertama kerja ".$this->tanggal($startDewi)." pukul 08.00 di kantor Jl. Kolonel Sudiarto No. 88.\n\nMohon membawa KTP, NPWP, dan buku tabungan untuk administrasi.", true],
            ['a', 4, '10:01', 'general', 'Baik, Pak. Sampai jumpa di hari pertama.', true],
        ]);
        $this->notify('dewi', 'application.hired', 'Selamat, kamu diterima bekerja', $app, 4, true);

        // ---- Dewi: Senior Backend, wawancara terjadwal ----
        $interviewDewi = $this->at(-2, '09:30');
        $app = $this->apply('dewi', 'backend', 16, 'Pengalaman saya membangun REST API Laravel dan menjalankan deployment Docker siap saya kembangkan di skala microservices bersama tim Maju Bahari.', [
            ['screening', 'passed', 16, 15, null],
            ['assessment', 'passed', 15, 8, 'Tes live coding selesai dengan skor 81/100.'],
            ['interview', 'in_progress', 3, null, 'Wawancara teknis bersama Lead Architect.', ['datetime' => $this->iso($interviewDewi), 'type' => 'online', 'meeting_url' => 'https://meet.google.com/mjb-dewi-int', 'interviewer' => 'Fahren Andrean dan Lead Architect']],
        ], 'interview');
        $this->thread($app, $maju, [
            ['r', 3, '15:40', 'interview', "Halo Dewi, selamat lolos tes teknis.\n\nKami mengundangmu wawancara teknis pada ".$this->tanggal($interviewDewi).' pukul 09.30 WIB lewat Google Meet. Tautan rapat tersedia di tab Perjalanan Rekrutmen.', true],
            ['a', 2, '08:15', 'question', 'Terima kasih atas undangannya. Apakah saya perlu menyiapkan presentasi proyek atau cukup diskusi teknis?', true],
            ['r', 2, '10:30', 'general', 'Cukup diskusi teknis. Kalau berkenan, siapkan satu proyek yang paling kamu banggakan untuk diceritakan sekitar 10 menit.', true],
            ['a', 1, '20:05', 'general', 'Baik, saya siapkan proyek sistem kasir. Terima kasih, Pak.', false],
        ]);
        $this->note($app, $maju, 8, 'Live coding 81/100. Kuat di Laravel, perlu digali pengalaman microservices.');
        $this->notify('dewi', 'application.interview', 'Kamu diundang wawancara', $app, 3, false, $interviewDewi);

        // ---- Dewi: Frontend Maju Bahari, seleksi berkas ----
        $this->apply('dewi', 'frontend_maju', 2, 'Saya membangun antarmuka React untuk sistem kasir 12 toko dan ingin fokus lebih dalam di frontend.', [
            ['screening', 'auto', 2, 2, null],
        ], 'screening');

        // ---- Andi: Frontend Solusindo, assessment ----
        $app = $this->apply('andi', 'frontend_solusindo', 14, 'Saya spesialis React, TypeScript, dan Tailwind CSS dengan pengalaman memimpin design system yang dipakai 5 tim produk.', [
            ['screening', 'passed', 14, 13, null],
            ['assessment', 'in_progress', 5, null, 'Studi kasus: membangun tiga komponen design system beserta dokumentasinya.'],
        ], 'assessment');
        $this->thread($app, $this->recruiters['solusindo'], [
            ['r', 5, '09:00', 'document_request', "Halo Andi, terima kasih sudah menunggu.\n\nTahap berikutnya adalah studi kasus: bangun komponen Button, Select, dan Dialog yang aksesibel dengan React dan Tailwind CSS, lengkap dengan dokumentasi singkat. Kirim tautan repositori lewat pesan ini dalam 5 hari.", true],
            ['a', 5, '13:22', 'question', 'Baik, Bu Intan. Apakah boleh memakai Radix UI sebagai dasar komponen, atau harus dari nol?', true],
            ['r', 4, '08:45', 'general', 'Boleh memakai Radix UI, yang kami nilai adalah API komponen, aksesibilitas, dan dokumentasinya.', true],
        ]);
        $this->notify('andi', 'application.assessment', 'Lamaranmu lanjut ke tahap Assessment', $app, 5, true);

        // ---- Andi: Senior Backend, ditolak ----
        $app = $this->apply('andi', 'backend', 25, 'Mencoba melamar posisi Backend Engineer meskipun fokus utama saya di frontend.', [
            ['screening', 'rejected', 25, 23, 'Belum memenuhi kualifikasi wajib PHP dan Laravel untuk posisi ini.'],
        ], 'rejected');
        $this->notify('andi', 'application.rejected', 'Lamaranmu belum dilanjutkan', $app, 23, true);

        // ---- Andi: Frontend Maju Bahari, wawancara tatap muka ----
        $interviewAndi = $this->at(-4, '13:00');
        $app = $this->apply('andi', 'frontend_maju', 18, 'Saya ingin membawa pengalaman design system dan optimasi performa ke dasbor operasional pelabuhan.', [
            ['screening', 'passed', 18, 17, null],
            ['assessment', 'passed', 17, 9, 'Take-home dasbor kontainer: struktur komponen dan pengujian sangat baik.'],
            ['interview', 'in_progress', 4, null, 'Wawancara tatap muka dengan tim produk.', ['datetime' => $this->iso($interviewAndi), 'type' => 'offline', 'meeting_url' => 'Kantor '.$kantor, 'interviewer' => 'Fahren Andrean dan Product Manager']],
        ], 'interview');
        $this->thread($app, $maju, [
            ['r', 4, '10:10', 'interview', "Halo Andi, hasil take-home kamu sangat baik.\n\nKami mengundangmu wawancara tatap muka pada ".$this->tanggal($interviewAndi)." pukul 13.00 WIB di kantor kami, {$kantor}.", true],
            ['a', 0, '08:40', 'question', 'Terima kasih, Pak. Apakah saya perlu membawa laptop untuk sesi live coding?', false],
        ]);
        $this->note($app, $maju, 9, 'Take-home terbaik di batch ini. Siapkan pertanyaan soal state management dan aksesibilitas.');
        $this->notify('andi', 'application.interview', 'Kamu diundang wawancara', $app, 4, false, $interviewAndi);

        // ---- Nadia: Frontend Maju Bahari, assessment ----
        $app = $this->apply('nadia', 'frontend_maju', 11, 'Saya terbiasa mengubah desain Figma menjadi antarmuka React dan TypeScript yang responsif.', [
            ['screening', 'passed', 11, 10, null],
            ['assessment', 'in_progress', 6, null, 'Take-home dasbor kontainer, tenggat 5 hari.'],
        ], 'assessment');
        $this->thread($app, $maju, [
            ['r', 6, '09:30', 'document_request', 'Halo Nadia, silakan kerjakan take-home dasbor kontainer sesuai brief di lampiran tahap Assessment. Kirim tautan repositori di sini paling lambat 5 hari lagi.', true],
            ['a', 1, '21:10', 'general', 'Selamat malam, Pak. Take-home sudah selesai, tautan repositori: https://github.com/nadiaputri-demo/dasbor-kontainer. Terima kasih.', false],
        ]);

        // ---- Siti: Cloud & DevOps Samudera, wawancara ----
        $interviewSiti = $this->at(-3, '14:00');
        $app = $this->apply('siti', 'devops_samudera', 20, 'Berpengalaman mengelola cluster Docker dan Kubernetes serta otomasi Python untuk workload data.', [
            ['screening', 'passed', 20, 19, null],
            ['assessment', 'passed', 19, 12, 'Simulasi deployment Kubernetes lulus dengan baik.'],
            ['interview', 'in_progress', 5, null, 'Wawancara teknis infrastruktur.', ['datetime' => $this->iso($interviewSiti), 'type' => 'online', 'meeting_url' => 'https://meet.google.com/smc-siti-int', 'interviewer' => 'Yoga Prasetyo dan VP of Engineering']],
        ], 'interview');
        $this->thread($app, $this->recruiters['samudera'], [
            ['r', 5, '11:00', 'interview', 'Halo Siti, kamu kami undang wawancara teknis pada '.$this->tanggal($interviewSiti).' pukul 14.00 WIB lewat Google Meet bersama VP of Engineering.', true],
            ['a', 5, '12:15', 'general', 'Terima kasih, Pak Yoga. Saya konfirmasi hadir.', true],
        ]);
        $this->notify('siti', 'application.interview', 'Kamu diundang wawancara', $app, 5, true, $interviewSiti);

        // ---- Siti: Data internship, seleksi berkas ----
        $this->apply('siti', 'data', 4, 'Siap berkontribusi pada pipeline data telemetri kapal menggunakan Python dan PostgreSQL.', [
            ['screening', 'auto', 4, 4, null],
        ], 'screening');

        // ---- Siti: DevOps Maju Bahari, seleksi berkas ----
        $this->apply('siti', 'devops_maju', 2, 'Pengalaman saya mengelola 30 layanan di Kubernetes dengan Terraform relevan dengan migrasi platform Maju Bahari.', [
            ['screening', 'auto', 2, 2, null],
        ], 'screening');

        // ---- Rizky: Senior Backend, menunggu tinjauan manual ----
        $app = $this->apply('rizky', 'backend', 0, 'Saya lulusan baru yang sudah membangun sistem penjualan dengan PHP dan MySQL dan siap belajar Laravel lebih dalam.', [
            ['screening', 'auto', 0, null, null],
        ], 'screening');
        $this->notifyRecruiter($maju, 'application.new', 'Lamaran baru masuk', 'Rizky Ramadhan melamar Senior Backend Engineer (Microservices)', "/recruiter/candidates/{$app->id}", 0, false);

        // ---- Rizky: DevOps Maju Bahari, ditolak di assessment ----
        $app = $this->apply('rizky', 'devops_maju', 10, 'Saya ingin belajar DevOps dan sudah mencoba Docker di proyek magang.', [
            ['screening', 'passed', 10, 9, 'Lolos ditinjau recruiter untuk diberi kesempatan tes.'],
            ['assessment', 'rejected', 9, 6, 'Tes Kubernetes belum memenuhi standar minimum. Disarankan melamar posisi junior.'],
        ], 'rejected');
        $this->notify('rizky', 'application.rejected', 'Lamaranmu belum dilanjutkan', $app, 6, true);

        // Pemberitahuan pesan belum dibaca untuk recruiter demo
        foreach (Application::whereIn('job_vacancy_id', [$this->jobs['backend']->id, $this->jobs['frontend_maju']->id, $this->jobs['devops_maju']->id])->get() as $a) {
            $last = ApplicationMessage::where('application_id', $a->id)->where('sender_role', 'applicant')->whereNull('read_at')->latest('id')->first();
            if ($last) {
                $this->notifyRecruiter($maju, 'message.new', 'Pesan baru dari '.$a->applicant->name, $a->jobVacancy->title, "/recruiter/candidates/{$a->id}?tab=messages", (int) $last->created_at->diffInDays(now()), false, $last->created_at);
            }
        }
    }

    /**
     * Buat atau perbarui satu lamaran beserta linimasa pipeline.
     * Tiap tahap: [stage, status, masuk (hari lalu), selesai (hari lalu atau null), catatan, jadwal wawancara].
     * Status 'auto' pada screening mengikuti aturan aplikasi: skor >= 80 lolos otomatis, di bawahnya ditinjau manual.
     */
    private function apply(string $who, string $jobKey, int $appliedDaysAgo, string $cover, array $stages, string $status): Application
    {
        $user = $this->people[$who];
        $job = $this->jobs[$jobKey];
        $appliedAt = $this->at($appliedDaysAgo, '08:30');
        $result = $this->match->calculate($user->skills ?? [], $job->requirements ?? []);

        $app = Application::firstOrNew(['user_id' => $user->id, 'job_vacancy_id' => $job->id]);
        if ($app->exists) {
            ApplicationMessage::where('application_id', $app->id)->get()->each->delete();
            ApplicationNote::where('application_id', $app->id)->delete();
            if ($app->cv_file_path) {
                Storage::disk('public')->delete($app->cv_file_path);
            }
        }

        // Salinan CV profil ke berkas lamaran, sama seperti saat melamar dengan CV dari profil
        $cvPath = 'resumes/'.Str::random(40).'.pdf';
        Storage::disk('public')->put($cvPath, Storage::disk(CvDocument::DISK)->get($this->cvs[$who]->path));

        $timeline = [];
        $last = $appliedAt;
        foreach ($stages as $i => [$stage, $st, $in, $out, $notes]) {
            $schedule = $stages[$i][5] ?? null;
            if ($st === 'auto') {
                $st = $result['score'] >= 80.0 ? 'passed' : 'in_progress';
                $out = $st === 'passed' ? $in : null;
            }
            $entered = $i === 0 ? $appliedAt : $this->at($in, '10:00');
            $completed = $out === null ? null : ($i === 0 && $out === $in ? $appliedAt : $this->at($out, '15:00'));
            $entry = [
                'stage' => $stage,
                'status' => $st,
                'entered_at' => $this->iso($entered),
                'completed_at' => $this->iso($completed),
                'notes' => $i === 0 ? trim("Hasil Mesin Pemadanan Otomatis: Skor {$result['score']}%. Kategori: {$result['category']}. ".($notes ?? '')) : $notes,
            ];
            if ($schedule) {
                $entry['interview_schedule'] = $schedule;
            }
            $timeline[] = $entry;
            $moment = $completed ?? $entered;
            $last = $moment->gt($last) ? $moment : $last;
            // Penolakan dicatat sebagai tahap 'rejected' seperti yang dilakukan PipelineController
            if ($st === 'rejected') {
                $timeline[] = ['stage' => 'rejected', 'status' => 'rejected', 'entered_at' => $this->iso($completed), 'completed_at' => $this->iso($completed), 'notes' => $notes];
            }
        }

        $app->fill([
            'cover_letter' => $cover,
            'cv_file_path' => $cvPath,
            'match_score' => $result['score'],
            'match_category' => $result['category'],
            'matched_skills' => $result['matched_skills'],
            'missing_skills' => $result['missing_skills'],
            'status' => $status,
            'job_snapshot' => [
                'title' => $job->title,
                'company' => $job->company,
                'description' => $job->description,
                'location' => $job->location,
                'employment_type' => $job->employment_type,
                'salary_min' => $job->salary_min,
                'salary_max' => $job->salary_max,
                'requirements' => $job->requirements,
                'expires_at' => $job->expires_at?->toIso8601String(),
                'posted_at' => ($job->published_at ?? $job->created_at)?->toIso8601String(),
                'captured_at' => $this->iso($appliedAt),
            ],
        ]);
        $app->save();
        $app->forceFill(['created_at' => $appliedAt, 'updated_at' => $last])->saveQuietly();

        $pipeline = PipelineTimeline::updateOrCreate(['application_id' => $app->id], [
            'current_stage' => $status,
            'stages' => $timeline,
        ]);
        $pipeline->forceFill(['created_at' => $appliedAt, 'updated_at' => $last])->saveQuietly();

        return $app;
    }

    /**
     * Percakapan lamaran. Tiap pesan: [r|a, hari lalu, jam, jenis, isi, sudah dibaca penerima, lampiran].
     * Lampiran berupa ['name' => ..., 'bytes' => ...] dan disimpan di disk privat seperti unggahan biasa.
     */
    private function thread(Application $app, User $recruiter, array $messages): void
    {
        foreach ($messages as $m) {
            [$role, $days, $time, $kind, $body, $read] = $m;
            $attachment = $m[6] ?? null;
            $at = $this->at($days, $time);
            $data = [
                'application_id' => $app->id,
                'sender_id' => $role === 'r' ? $recruiter->id : $app->user_id,
                'sender_role' => $role === 'r' ? 'recruiter' : 'applicant',
                'kind' => $kind,
                'body' => $body,
                'read_at' => $read ? $at->copy()->addMinutes(25)->min(now()) : null,
            ];
            if ($attachment) {
                $path = "message_attachments/{$app->id}/".Str::random(40).'.pdf';
                Storage::disk(ApplicationMessage::DISK)->put($path, $attachment['bytes']);
                $data += ['attachment_path' => $path, 'attachment_name' => $attachment['name'], 'attachment_mime' => 'application/pdf', 'attachment_size' => strlen($attachment['bytes'])];
            }
            $msg = ApplicationMessage::create($data);
            $msg->forceFill(['created_at' => $at, 'updated_at' => $at])->saveQuietly();
        }
    }

    private function note(Application $app, User $author, int $daysAgo, string $body): void
    {
        $note = ApplicationNote::create(['application_id' => $app->id, 'author_id' => $author->id, 'body' => $body]);
        $note->forceFill(['created_at' => $this->at($daysAgo, '16:00'), 'updated_at' => $this->at($daysAgo, '16:00')])->saveQuietly();
    }

    /** Pemberitahuan pelamar dengan format yang sama seperti PipelineController dan ApplicationMessageController. */
    private function notify(string $who, string $type, string $title, Application $app, int $daysAgo, bool $read, ?Carbon $when = null, ?string $tab = null): void
    {
        $user = $this->people[$who];
        $job = $app->jobVacancy;
        $where = trim($job->title.' · '.$job->company, ' ·');
        $body = $type === 'message.new' ? $job->title : ($when ? $where.' · '.$when->copy()->setTimezone(self::TZ)->locale('id')->translatedFormat('l, j F Y H.i') : $where);
        $link = '/my-dock?lamaran='.$app->id.($tab ? '&tab='.$tab : '');
        $this->storeNotification($user, $type, $title, $body, $link, $this->at($daysAgo, '10:30'), $read);
    }

    private function notifyRecruiter(User $user, string $type, string $title, string $body, string $link, int $daysAgo, bool $read, ?Carbon $at = null): void
    {
        $this->storeNotification($user, $type, $title, $body, $link, $at ?? $this->at($daysAgo, '08:35'), $read);
    }

    private function storeNotification(User $user, string $type, string $title, string $body, string $link, Carbon $at, bool $read): void
    {
        UserNotification::where('user_id', $user->id)->where('link', $link)->where('type', $type)->delete();
        $n = UserNotification::create(['user_id' => $user->id, 'type' => $type, 'title' => $title, 'body' => $body, 'link' => $link, 'read_at' => $read ? $at->copy()->addHour()->min(now()) : null]);
        $n->forceFill(['created_at' => $at])->saveQuietly();
    }

    /** Surat penawaran kerja dalam PDF yang benar-benar bisa dibuka. */
    private function offerLetter(string $name, string $position, int $salary, Carbon $start, Carbon $deadline, string $file, string $company = 'PT Teknologi Maju Bahari', string $signer = 'Fahren Andrean'): array
    {
        $rp = 'Rp'.number_format($salary, 0, ',', '.');
        $pdf = (new DemoPdf)->title('Surat Penawaran Kerja')
            ->text($company, 11, true, 2)
            ->text('Draf untuk ditinjau kandidat. Dokumen final ditandatangani setelah konfirmasi.', 9, false, 8)
            ->text('Kepada Yth. '.$name, 10.5, true, 6)
            ->text('Dengan hormat, berdasarkan hasil rangkaian seleksi, kami dengan senang hati menawarkan posisi berikut kepada Anda.')
            ->heading('Rincian Penawaran')
            ->row('Posisi', $position)
            ->row('Gaji pokok per bulan', $rp)
            ->row('Tanggal mulai', $this->tanggal($start))
            ->row('Batas konfirmasi', $this->tanggal($deadline))
            ->heading('Fasilitas')
            ->bullet('BPJS Kesehatan dan BPJS Ketenagakerjaan.')
            ->bullet('Tunjangan hari raya sesuai ketentuan yang berlaku.')
            ->bullet('Masa percobaan 3 bulan dengan evaluasi bersama atasan langsung.')
            ->space(8)
            ->text('Mohon sampaikan konfirmasi Anda melalui fitur Pesan di JobHarbour sebelum batas waktu di atas.')
            ->space(16)
            ->text('Hormat kami,', 10, false, 22)
            ->text($signer, 10, true, 1)
            ->text('Tim Rekrutmen '.$company, 9.5);

        return ['name' => $file, 'bytes' => $pdf->output()];
    }

    /* ================================================================== lowongan tersimpan */

    private function seedSavedJobs(): void
    {
        foreach (['budi' => ['devops_maju', 'frontend_maju'], 'andi' => ['frontend_maju'], 'dewi' => ['devops_samudera'], 'siti' => ['devops_maju']] as $who => $keys) {
            foreach ($keys as $key) {
                $saved = SavedJob::firstOrCreate(['user_id' => $this->people[$who]->id, 'job_vacancy_id' => $this->jobs[$key]->id]);
                $saved->forceFill(['created_at' => $this->at(12), 'updated_at' => $this->at(12)])->saveQuietly();
            }
        }
    }
}
