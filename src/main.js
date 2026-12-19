import './style.css';
import { ethers } from 'ethers';
import { CONTRACT_ADDRESS, ADMIN_ADDRESS, DEFAULT_RECIPIENT_ADDRESS, ABI, EXPECTED_CONTRACT_VERSION } from './config.js';

const RPC_SEPOLIA = 'https://ethereum-sepolia-rpc.publicnode.com';
const ETHERSCAN = 'https://sepolia.etherscan.io/';
const STORAGE_KEY_CONTRACT = 'bantuansosial_v2_contract';
const ID_STATUS = ['Hak ditetapkan', 'Menunggu konfirmasi', 'Dikonfirmasi', 'Dilaporkan', 'Dibatalkan'];
const ID_STATUS_PENGAJUAN = ['Menunggu admin', 'Disetujui', 'Ditolak', 'Dibatalkan'];

const ambil = id => document.getElementById(id);
const rpcPublik = new ethers.JsonRpcProvider(RPC_SEPOLIA);

let alamatKontrakAktif = '';
let kontrakBaca = null;
let kontrakTulis = null;
let alamatAktif = '';
let alamatAdmin = ADMIN_ADDRESS;
let peran = 'pengunjung';
let daftarBantuan = [];
let daftarPengajuan = [];
let daftarPenerimaTerdaftar = [];
let penundaPesan;

function dapatkanAlamatKontrakAwal() {
  if (CONTRACT_ADDRESS && CONTRACT_ADDRESS.trim()) return CONTRACT_ADDRESS.trim();
  const tersimpan = localStorage.getItem(STORAGE_KEY_CONTRACT);
  return tersimpan ? tersimpan.trim() : '';
}

function inisialisasiKontrak(alamat) {
  alamatKontrakAktif = '';
  kontrakBaca = null;
  kontrakTulis = null;
  if (!alamat) return false;
  try {
    const checksum = ethers.getAddress(alamat);
    alamatKontrakAktif = checksum;
    kontrakBaca = new ethers.Contract(checksum, ABI, rpcPublik);
    return true;
  } catch {
    return false;
  }
}

function ambilPesanError(error) {
  if (error?.code === 'ACTION_REJECTED') return 'Transaksi dibatalkan di MetaMask.';
  if (error?.code === 'INSUFFICIENT_FUNDS') return 'Saldo Sepolia ETH tidak cukup untuk biaya gas.';
  if (error?.code === 'NETWORK_ERROR') return 'Koneksi jaringan terputus. Coba lagi.';
  const alasanKontrak = error?.reason || error?.revert?.args?.[0];
  if (alasanKontrak) return alasanKontrak;
  if (error?.code === 'CALL_EXCEPTION') {
    return error.shortMessage || 'Smart contract menolak transaksi karena syarat kontrak tidak terpenuhi.';
  }
  return error?.shortMessage || error?.message || 'Terjadi kesalahan yang tidak diketahui.';
}

function tampilkanPesan(pesan, jenis = 'info', tautan) {
  const kotak = ambil('status');
  kotak.replaceChildren();
  kotak.append(document.createTextNode(pesan));
  kotak.className = 'toast ' + jenis;
  if (tautan) {
    const link = document.createElement('a');
    link.href = tautan;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'Lihat transaksi';
    kotak.append(link);
  }
  kotak.hidden = false;
  clearTimeout(penundaPesan);
  if (jenis !== 'error') penundaPesan = setTimeout(() => (kotak.hidden = true), 8000);
}

function buatElemen(tag, kelas, teks) {
  const elemen = document.createElement(tag);
  if (kelas) elemen.className = kelas;
  if (teks !== undefined) elemen.textContent = teks;
  return elemen;
}

function singkatAlamat(alamat) {
  if (!alamat) return '';
  return alamat.slice(0, 6) + '...' + alamat.slice(-4);
}

function statusBadge(status) {
  return buatElemen('span', 'status status-' + status, ID_STATUS[status] || 'Tidak diketahui');
}

function waktuTampil(timestamp) {
  if (!timestamp || timestamp === 0n) return '—';
  return new Date(Number(timestamp) * 1000).toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function setPeran(peranBaru, akun = '', kodePenerima = '') {
  peran = peranBaru;
  alamatAktif = akun;
  if (peranBaru === 'pengunjung') kontrakTulis = null;

  const label = {
    pengunjung: ['Pengunjung', 'Data publik', ''],
    admin: ['Admin', singkatAlamat(akun), 'admin'],
    penerima: ['Penerima', singkatAlamat(akun), 'other'],
    userBiasa: ['User terhubung', singkatAlamat(akun), 'other'],
  }[peranBaru];

  ambil('walletLabel').textContent = label[0];
  ambil('walletInfo').textContent = label[1];
  ambil('dot').className = 'dot ' + label[2];
  ambil('btnConnect').textContent = peranBaru === 'pengunjung' ? 'Hubungkan MetaMask' : 'Putuskan';
  ambil('btnSwitchAccount').hidden = peranBaru === 'pengunjung';
  ambil('adminPanel').hidden = peranBaru !== 'admin';
  ambil('userPanel').hidden = peranBaru !== 'penerima' && peranBaru !== 'userBiasa';
  ambil('notice').hidden = true;

  if (peranBaru === 'penerima') {
    ambil('kodeSaya').textContent = 'Kode ' + kodePenerima;
    ambil('grupKodeUsulan').hidden = true;
    ambil('kodeUsulan').required = false;
  } else if (peranBaru === 'userBiasa') {
    ambil('kodeSaya').textContent = singkatAlamat(akun);
    ambil('grupKodeUsulan').hidden = false;
    ambil('kodeUsulan').required = true;
    if (alamatAdmin) {
      ambil('notice').textContent = `Wallet aktif di MetaMask: ${akun} (Admin kontrak: ${alamatAdmin}). Klik Ganti Akun untuk pindah wallet.`;
      ambil('notice').hidden = false;
    }
  }
}

async function verifikasiKontrakKompatibel() {
  if (!kontrakBaca) return false;
  let pesanError =
    'Kontrak pada alamat ini masih versi lama. Ganti kode di Remix dengan BantuanSosial.sol terbaru, deploy ulang, lalu tempel alamat kontrak baru.';
  try {
    const bytecode = await rpcPublik.getCode(alamatKontrakAktif);
    if (!bytecode || bytecode === '0x') {
      pesanError = 'Alamat ini bukan smart contract di jaringan Sepolia (pastikan Anda menempel alamat kontrak hasil Deploy di Remix, bukan alamat wallet pribadi).';
    } else {
      const versi = await kontrakBaca.VERSI_KONTRAK();
      if (versi === EXPECTED_CONTRACT_VERSION) return true;
    }
  } catch {
    // Kontrak versi lama atau jaringan/alamat tidak sesuai ABI v2.
  }
  const alamatLama = alamatKontrakAktif;
  kontrakBaca = null;
  kontrakTulis = null;
  alamatKontrakAktif = '';
  ambil('configBar').hidden = false;
  ambil('inputContractAddress').value = alamatLama;
  ambil('btnResetContract').hidden = !localStorage.getItem(STORAGE_KEY_CONTRACT);
  tampilkanPesan(pesanError, 'error');
  return false;
}

async function bacaSemuaData() {
  const [jumlahBantuan, jumlahPengajuan, alamatPenerimaArr] = await Promise.all([
    kontrakBaca.jumlahBantuanTerdaftar(),
    kontrakBaca.jumlahPengajuanTerdaftar(),
    kontrakBaca.daftarAlamatPenerima(),
  ]);

  const [bList, pList, rList] = await Promise.all([
    Promise.all(
      Array.from({ length: Number(jumlahBantuan) }, async (_, idx) => {
        const d = await kontrakBaca.ambilBantuan(idx + 1);
        return {
          id: Number(d.id),
          alamatPenerima: d.alamatPenerima,
          kode: d.kodePenerima,
          jenis: d.jenisBantuan,
          hak: d.jumlahHak,
          disalurkan: d.jumlahDisalurkan,
          waktuPenetapan: d.waktuPenetapan,
          waktuPenyaluran: d.waktuPenyaluran,
          waktuKonfirmasi: d.waktuKonfirmasi,
          status: Number(d.statusBantuan),
          catatanLaporan: d.catatanLaporan,
        };
      })
    ),
    Promise.all(
      Array.from({ length: Number(jumlahPengajuan) }, async (_, idx) => {
        const p = await kontrakBaca.ambilPengajuan(idx + 1);
        return {
          id: Number(p.id),
          pemohon: p.pemohon,
          kodeUsulan: p.kodeUsulan,
          jenisBantuan: p.jenisBantuan,
          catatanPemohon: p.catatanPemohon,
          waktuPengajuan: p.waktuPengajuan,
          status: Number(p.status),
          idBantuanTerkait: Number(p.idBantuanTerkait),
          catatanAdmin: p.catatanAdmin,
        };
      })
    ),
    Promise.all(
      alamatPenerimaArr.map(async addr => {
        const info = await kontrakBaca.ambilDataPenerima(addr);
        return { alamat: addr, kode: info.kodePenerima };
      })
    ),
  ]);

  daftarBantuan = bList;
  daftarPengajuan = pList;
  daftarPenerimaTerdaftar = rList;
}

function tampilkanBelumDikonfigurasi() {
  ambil('configBar').hidden = false;
  ['statPenerima', 'statPenyaluran', 'statTotal', 'statJenis'].forEach(id => (ambil(id).textContent = '—'));
  ambil('grafik').replaceChildren(buatElemen('p', 'empty-note', 'Masukkan alamat kontrak Sepolia di atas atau di src/config.js.'));
  const isiTabel = ambil('tabelRiwayat');
  isiTabel.replaceChildren();
  const sel = isiTabel.insertRow().insertCell();
  sel.colSpan = 8;
  sel.className = 'empty';
  sel.textContent = 'Kontrak belum dikonfigurasi.';
  ambil('jumlahCatatan').textContent = '0 bantuan';
  ambil('chainInfo').textContent = 'Kontrak belum dikonfigurasi. Deploy contracts/BantuanSosial.sol ke Sepolia lalu isi alamatnya.';
}

async function muatData() {
  if (!kontrakBaca) {
    tampilkanBelumDikonfigurasi();
    return;
  }

  try {
    const [jumlahPenerima, jumlahPenyaluran, totalDisalurkan, adminOnChain] = await Promise.all([
      kontrakBaca.jumlahPenerima(),
      kontrakBaca.jumlahPenyaluran(),
      kontrakBaca.totalDisalurkan(),
      kontrakBaca.admin(),
    ]);
    alamatAdmin = adminOnChain;
    await bacaSemuaData();

    ambil('configBar').hidden = Boolean(CONTRACT_ADDRESS && CONTRACT_ADDRESS.trim());
    ambil('inputContractAddress').value = alamatKontrakAktif;
    ambil('btnResetContract').hidden = !localStorage.getItem(STORAGE_KEY_CONTRACT);

    ambil('statPenerima').textContent = Number(jumlahPenerima).toLocaleString('id-ID');
    ambil('statPenyaluran').textContent = Number(jumlahPenyaluran).toLocaleString('id-ID');
    ambil('statTotal').textContent = BigInt(totalDisalurkan).toLocaleString('id-ID') + ' unit';
    const jenisUnik = new Set(daftarBantuan.map(data => data.jenis.toLocaleLowerCase('id-ID')));
    ambil('statJenis').textContent = jenisUnik.size.toLocaleString('id-ID');

    tampilkanGrafik();
    tampilkanRiwayat();
    if (peran === 'admin') isiPanelAdmin();
    if (peran === 'penerima' || peran === 'userBiasa') isiPanelUser();

    const urlKontrak = ETHERSCAN + 'address/' + alamatKontrakAktif;
    ambil('chainInfo').replaceChildren();
    ambil('chainInfo').append(document.createTextNode('Jaringan: Ethereum Sepolia · Kontrak: '));
    const link = document.createElement('a');
    link.href = urlKontrak;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = alamatKontrakAktif;
    ambil('chainInfo').append(link);
    ambil('linkKontrak').href = urlKontrak;
    ambil('linkKontrak').hidden = false;
  } catch (error) {
    tampilkanPesan('Gagal membaca data kontrak: ' + ambilPesanError(error), 'error');
  }
}

function tampilkanGrafik() {
  const perJenis = new Map();
  daftarBantuan.forEach(bantuan => {
    const kunci = bantuan.jenis.toLocaleLowerCase('id-ID');
    const grup = perJenis.get(kunci) || { nama: bantuan.jenis, total: 0n };
    grup.total += BigInt(bantuan.disalurkan);
    perJenis.set(kunci, grup);
  });
  const daftarJenis = [...perJenis.values()].sort((a, b) => (a.total > b.total ? -1 : a.total < b.total ? 1 : 0));
  const grafik = ambil('grafik');
  grafik.replaceChildren();
  if (!daftarJenis.length) {
    grafik.append(buatElemen('p', 'empty-note', 'Belum ada data bantuan.'));
    return;
  }
  const terbesar = daftarJenis.reduce((nilai, item) => (item.total > nilai ? item.total : nilai), 1n);
  daftarJenis.forEach(jenis => {
    const baris = buatElemen('div', 'chart-row');
    const judul = buatElemen('div', 'grafik-top');
    judul.append(buatElemen('span', '', jenis.nama), buatElemen('span', '', jenis.total.toLocaleString('id-ID') + ' unit'));
    const batang = buatElemen('div', 'grafik-bar');
    const isi = buatElemen('div', 'grafik-fill');
    isi.style.width = (Number((jenis.total * 10000n) / terbesar) / 100) + '%';
    batang.append(isi);
    baris.append(judul, batang);
    grafik.append(baris);
  });
}

function tampilkanRiwayat() {
  const kataCari = ambil('cari').value.trim().toLocaleLowerCase('id-ID');
  const tampilan = daftarBantuan
    .filter(b => {
      const status = ID_STATUS[b.status] || '';
      return (
        !kataCari ||
        b.kode.toLocaleLowerCase('id-ID').includes(kataCari) ||
        b.alamatPenerima.toLocaleLowerCase('id-ID').includes(kataCari) ||
        b.jenis.toLocaleLowerCase('id-ID').includes(kataCari) ||
        status.toLocaleLowerCase('id-ID').includes(kataCari)
      );
    })
    .slice()
    .reverse();

  ambil('jumlahCatatan').textContent = tampilan.length.toLocaleString('id-ID') + ' bantuan';
  const isiTabel = ambil('tabelRiwayat');
  isiTabel.replaceChildren();
  if (!tampilan.length) {
    const sel = isiTabel.insertRow().insertCell();
    sel.colSpan = 8;
    sel.className = 'empty';
    sel.textContent = daftarBantuan.length ? 'Tidak ada bantuan yang cocok.' : 'Belum ada data bantuan.';
    return;
  }

  tampilan.forEach(b => {
    const baris = isiTabel.insertRow();
    baris.insertCell().textContent = '#' + b.id;
    baris.insertCell().textContent = b.kode;
    const selWallet = baris.insertCell();
    selWallet.className = 'mono';
    selWallet.textContent = singkatAlamat(b.alamatPenerima);
    selWallet.title = b.alamatPenerima;
    baris.insertCell().textContent = b.jenis + (b.status === 3 && b.catatanLaporan ? ` (${b.catatanLaporan})` : '');
    baris.insertCell().textContent = b.hak.toLocaleString('id-ID') + ' unit';
    baris.insertCell().textContent = b.disalurkan.toLocaleString('id-ID') + ' unit';
    const selStatus = baris.insertCell();
    selStatus.append(statusBadge(b.status));
    baris.insertCell().textContent = waktuTampil(b.waktuKonfirmasi || b.waktuPenyaluran || b.waktuPenetapan);
  });
}

function isiPanelAdmin() {
  const wadahPengajuan = ambil('daftarPengajuanAdmin');
  wadahPengajuan.replaceChildren();
  const menunggu = daftarPengajuan.filter(p => p.status === 0);
  if (!menunggu.length) {
    wadahPengajuan.append(buatElemen('p', 'empty-note', 'Belum ada pengajuan menunggu.'));
  } else {
    menunggu.forEach(p => {
      const item = buatElemen('div', 'request-item');
      const top = buatElemen('div', 'request-top');
      top.append(buatElemen('strong', '', `#${p.id} · ${p.kodeUsulan}`), buatElemen('span', 'badge', p.jenisBantuan));
      const meta = buatElemen('div', 'request-meta');
      meta.append(buatElemen('span', 'mono', p.pemohon), buatElemen('span', '', waktuTampil(p.waktuPengajuan)));
      const cat = buatElemen('p', 'hint', p.catatanPemohon || '—');

      const aksi = buatElemen('div', 'request-actions');
      const inputJenis = document.createElement('input');
      inputJenis.value = p.jenisBantuan;
      inputJenis.maxLength = 40;
      inputJenis.placeholder = 'Jenis bantuan';

      const inputHak = document.createElement('input');
      inputHak.type = 'number';
      inputHak.min = '1';
      inputHak.step = '1';
      inputHak.placeholder = 'Jumlah hak (unit)';

      const btnSetujui = buatElemen('button', 'btn btn-sm', 'Setujui');
      btnSetujui.type = 'button';
      btnSetujui.addEventListener('click', async () => {
        try {
          const jenis = inputJenis.value.trim();
          if (!jenis) throw new Error('Jenis bantuan wajib diisi.');
          const hak = jumlahValid(inputHak.value, 'Jumlah hak');
          await kirimTransaksi(btnSetujui, 'setujuiPengajuan', [p.id, jenis, hak], `Pengajuan #${p.id} disetujui.`, 'Setujui');
        } catch (err) {
          tampilkanPesan(ambilPesanError(err), 'error');
        }
      });

      const rejectRow = buatElemen('div', 'request-reject-row');
      const inputAlasan = document.createElement('input');
      inputAlasan.maxLength = 160;
      inputAlasan.placeholder = 'Alasan penolakan';
      const btnTolak = buatElemen('button', 'btn btn-danger btn-sm', 'Tolak');
      btnTolak.type = 'button';
      btnTolak.addEventListener('click', async () => {
        try {
          const alasan = inputAlasan.value.trim();
          if (!alasan) throw new Error('Alasan penolakan wajib diisi.');
          await kirimTransaksi(btnTolak, 'tolakPengajuan', [p.id, alasan], `Pengajuan #${p.id} ditolak.`, 'Tolak');
        } catch (err) {
          tampilkanPesan(ambilPesanError(err), 'error');
        }
      });

      aksi.append(inputJenis, inputHak, btnSetujui);
      rejectRow.append(inputAlasan, btnTolak);
      item.append(top, meta, cat, aksi, rejectRow);
      wadahPengajuan.append(item);
    });
  }

  const pilPenerima = ambil('pilihPenerimaHak');
  pilPenerima.replaceChildren();
  const optDefault = document.createElement('option');
  optDefault.value = '';
  optDefault.textContent = daftarPenerimaTerdaftar.length ? '-- Pilih penerima terdaftar --' : 'Belum ada penerima terdaftar';
  pilPenerima.append(optDefault);
  daftarPenerimaTerdaftar.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.alamat;
    opt.textContent = `${p.kode} · ${singkatAlamat(p.alamat)}`;
    pilPenerima.append(opt);
  });

  const pilSalur = ambil('pilihBantuan');
  pilSalur.replaceChildren();
  const bisaSalur = daftarBantuan.filter(b => b.status === 0);
  const awalSalur = document.createElement('option');
  awalSalur.value = '';
  awalSalur.textContent = bisaSalur.length ? 'Pilih bantuan' : 'Tidak ada bantuan menunggu penyaluran';
  pilSalur.append(awalSalur);
  bisaSalur.forEach(b => {
    const opt = document.createElement('option');
    opt.value = String(b.id);
    opt.textContent = `#${b.id} · ${b.kode} · ${b.jenis} · hak ${b.hak.toLocaleString('id-ID')} unit`;
    pilSalur.append(opt);
  });

  const pilBatal = ambil('pilihBatal');
  pilBatal.replaceChildren();
  const bisaBatal = daftarBantuan.filter(b => b.status === 0);
  const awalBatal = document.createElement('option');
  awalBatal.value = '';
  awalBatal.textContent = bisaBatal.length ? 'Pilih bantuan untuk dibatalkan' : 'Tidak ada hak yang dapat dibatalkan';
  pilBatal.append(awalBatal);
  bisaBatal.forEach(b => {
    const opt = document.createElement('option');
    opt.value = String(b.id);
    opt.textContent = `#${b.id} · ${b.kode} · ${b.jenis}`;
    pilBatal.append(opt);
  });

  const pilLaporan = ambil('pilihLaporan');
  pilLaporan.replaceChildren();
  const laporan = daftarBantuan.filter(b => b.status === 3);
  const awalLap = document.createElement('option');
  awalLap.value = '';
  awalLap.textContent = laporan.length ? 'Pilih laporan' : 'Tidak ada laporan menunggu tindakan';
  pilLaporan.append(awalLap);
  laporan.forEach(b => {
    const opt = document.createElement('option');
    opt.value = String(b.id);
    opt.textContent = `#${b.id} · ${b.kode} · ${b.jenis} (hak ${b.hak.toLocaleString('id-ID')} unit)`;
    pilLaporan.append(opt);
  });
  perbaruiDetailLaporanAdmin();
}

function perbaruiDetailLaporanAdmin() {
  const id = Number(ambil('pilihLaporan').value);
  const detailEl = ambil('detailLaporanAdmin');
  const bantuan = daftarBantuan.find(b => b.id === id);
  if (!bantuan) {
    detailEl.hidden = true;
    return;
  }
  detailEl.textContent = `Laporan penerima: "${bantuan.catatanLaporan}" · Disalurkan sebelumnya: ${bantuan.disalurkan.toLocaleString('id-ID')} dari ${bantuan.hak.toLocaleString('id-ID')} unit`;
  detailEl.hidden = false;
}

function isiPanelUser() {
  const daftarReqSaya = ambil('daftarPengajuanSaya');
  daftarReqSaya.replaceChildren();
  const pengajuanSaya = daftarPengajuan
    .filter(p => p.pemohon.toLowerCase() === alamatAktif.toLowerCase())
    .slice()
    .reverse();

  if (!pengajuanSaya.length) {
    daftarReqSaya.append(buatElemen('p', 'empty-note', 'Belum ada pengajuan.'));
  } else {
    pengajuanSaya.forEach(p => {
      const kartu = buatElemen('div', 'mini-request');
      const head = buatElemen('div', 'mini-request-head');
      const badgeCls = p.status === 0 ? 'status-0' : p.status === 1 ? 'status-2' : 'status-3';
      head.append(buatElemen('span', '', `#${p.id} · ${p.jenisBantuan}`), buatElemen('span', 'status ' + badgeCls, ID_STATUS_PENGAJUAN[p.status]));
      kartu.append(head);

      if (p.status === 1) {
        kartu.append(buatElemen('p', '', `Disetujui sebagai bantuan #${p.idBantuanTerkait}.`));
      } else if (p.status === 2 || p.status === 3) {
        kartu.append(buatElemen('p', '', p.catatanAdmin));
      } else {
        kartu.append(buatElemen('p', '', `Kode ${p.kodeUsulan} · Menunggu persetujuan admin.`));
        const actWrap = buatElemen('div', 'mini-request-actions');
        const btnBatalReq = buatElemen('button', 'btn btn-secondary btn-sm', 'Batalkan pengajuan');
        btnBatalReq.type = 'button';
        btnBatalReq.addEventListener('click', () =>
          kirimTransaksi(btnBatalReq, 'batalkanPengajuanSaya', [p.id], `Pengajuan #${p.id} dibatalkan.`, 'Batalkan pengajuan')
        );
        actWrap.append(btnBatalReq);
        kartu.append(actWrap);
      }
      daftarReqSaya.append(kartu);
    });
  }

  const daftarSaya = ambil('daftarSaya');
  daftarSaya.replaceChildren();
  const bantuanSaya = daftarBantuan
    .filter(b => b.alamatPenerima.toLowerCase() === alamatAktif.toLowerCase())
    .slice()
    .reverse();

  if (!bantuanSaya.length) {
    daftarSaya.append(buatElemen('p', 'empty-note', 'Belum ada bantuan untuk wallet ini.'));
    return;
  }

  bantuanSaya.forEach(b => {
    const kartu = buatElemen('article', 'card recipient-card');
    const kepala = buatElemen('div', 'recipient-head');
    kepala.append(buatElemen('h3', '', `#${b.id} · ${b.jenis}`), statusBadge(b.status));
    const rincian = buatElemen('div', 'recipient-details');
    [
      ['Jumlah hak', b.hak.toLocaleString('id-ID') + ' unit'],
      ['Disalurkan', b.disalurkan.toLocaleString('id-ID') + ' unit'],
      ['Waktu catat', waktuTampil(b.waktuPenyaluran || b.waktuPenetapan)],
    ].forEach(([judul, nilai]) => {
      const bagian = buatElemen('div');
      bagian.append(buatElemen('span', '', judul), buatElemen('strong', '', nilai));
      rincian.append(bagian);
    });
    kartu.append(kepala, rincian);

    if (b.status === 3 && b.catatanLaporan) {
      kartu.append(buatElemen('p', 'hint', `Laporan Anda: ${b.catatanLaporan}`));
    }

    if (b.status === 1) {
      const tindakan = buatElemen('div', 'recipient-actions');
      const tombolKonfirmasi = buatElemen('button', 'btn', 'Konfirmasi penerimaan');
      tombolKonfirmasi.type = 'button';
      tombolKonfirmasi.addEventListener('click', () =>
        kirimTransaksi(tombolKonfirmasi, 'konfirmasiPenerimaan', [b.id], 'Penerimaan berhasil dikonfirmasi.', 'Konfirmasi penerimaan')
      );

      const tombolLapor = buatElemen('button', 'btn btn-report', 'Laporkan ketidaksesuaian');
      tombolLapor.type = 'button';
      tindakan.append(tombolKonfirmasi, tombolLapor);
      kartu.append(tindakan);

      const boxLapor = buatElemen('div', 'report-box');
      boxLapor.hidden = true;
      const inputAlasan = document.createElement('input');
      inputAlasan.maxLength = 160;
      inputAlasan.placeholder = 'Alasan ketidaksesuaian';
      const btnKirimLapor = buatElemen('button', 'btn btn-report btn-sm', 'Kirim laporan');
      btnKirimLapor.type = 'button';
      btnKirimLapor.addEventListener('click', async () => {
        try {
          const alasan = inputAlasan.value.trim();
          if (!alasan) throw new Error('Alasan ketidaksesuaian wajib diisi.');
          await kirimTransaksi(btnKirimLapor, 'laporkanKetidaksesuaian', [b.id, alasan], 'Laporan ketidaksesuaian dicatat.', 'Kirim laporan');
        } catch (err) {
          tampilkanPesan(ambilPesanError(err), 'error');
        }
      });
      boxLapor.append(inputAlasan, btnKirimLapor);
      kartu.append(boxLapor);

      tombolLapor.addEventListener('click', () => {
        boxLapor.hidden = !boxLapor.hidden;
      });
    }

    daftarSaya.append(kartu);
  });
}

async function kirimTransaksi(tombol, namaFungsi, argumen, pesanSukses, labelAsli = '') {
  const teksAwal = labelAsli || tombol.textContent;
  try {
    if (!kontrakTulis) throw new Error('Hubungkan MetaMask terlebih dahulu.');
    tombol.disabled = true;
    tombol.textContent = 'Memproses...';
    tampilkanPesan('Konfirmasi transaksi di MetaMask.');
    await kontrakTulis[namaFungsi].staticCall(...argumen);
    await kontrakTulis[namaFungsi].estimateGas(...argumen);
    const transaksi = await kontrakTulis[namaFungsi](...argumen);
    tampilkanPesan('Transaksi dikirim. Menunggu konfirmasi Sepolia...');
    const receipt = await transaksi.wait();
    if (!receipt || Number(receipt.status) !== 1) throw new Error('Transaksi ditolak di blockchain. Data tidak berubah.');
    await muatData();
    tampilkanPesan(pesanSukses, 'info', ETHERSCAN + 'tx/' + transaksi.hash);
    return true;
  } catch (error) {
    tampilkanPesan('Transaksi ditolak: ' + ambilPesanError(error), 'error');
    return false;
  } finally {
    tombol.disabled = false;
    tombol.textContent = teksAwal;
  }
}

async function hubungkanWallet(diam = false) {
  try {
    if (!window.ethereum) throw new Error('MetaMask belum terpasang atau belum aktif.');
    if (!kontrakBaca) {
      const isiInput = ambil('inputContractAddress').value.trim();
      if (isiInput && inisialisasiKontrak(isiInput)) {
        const ok = await verifikasiKontrakKompatibel();
        if (ok) localStorage.setItem(STORAGE_KEY_CONTRACT, alamatKontrakAktif);
      }
    }
    if (!kontrakBaca) throw new Error('Alamat kontrak Sepolia hasil deploy Remix belum diisi.');

    let providerWallet = new ethers.BrowserProvider(window.ethereum);
    const akunTersedia = await providerWallet.send(diam ? 'eth_accounts' : 'eth_requestAccounts', []);
    if (!akunTersedia.length) {
      setPeran('pengunjung');
      return;
    }

    let jaringan = await providerWallet.getNetwork();
    if (jaringan.chainId !== 11155111n) {
      await providerWallet.send('wallet_switchEthereumChain', [{ chainId: '0xaa36a7' }]);
      providerWallet = new ethers.BrowserProvider(window.ethereum);
      jaringan = await providerWallet.getNetwork();
    }
    if (jaringan.chainId !== 11155111n) throw new Error('Pilih jaringan Ethereum Sepolia di MetaMask.');

    const penandatangan = await providerWallet.getSigner();
    const akun = await penandatangan.getAddress();
    kontrakTulis = kontrakBaca.connect(penandatangan);

    alamatAdmin = await kontrakBaca.admin();

    if (akun.toLowerCase() === alamatAdmin.toLowerCase()) {
      setPeran('admin', akun);
      const saldo = ethers.formatEther(await rpcPublik.getBalance(akun));
      ambil('gas').textContent = 'Saldo gas: ' + Number(saldo).toFixed(4) + ' Sepolia ETH';
      if (!diam) tampilkanPesan('Wallet admin terhubung di Sepolia.');
      await muatData();
      return;
    }

    const [terdaftar, kodePenerima] = await kontrakBaca.ambilDataPenerima(akun);
    if (terdaftar) {
      setPeran('penerima', akun, kodePenerima);
      if (!diam) tampilkanPesan('Wallet penerima terhubung (' + kodePenerima + ').');
    } else {
      setPeran('userBiasa', akun);
      if (!diam) tampilkanPesan('Wallet user terhubung.');
    }
    await muatData();
  } catch (error) {
    if (!diam) tampilkanPesan('Gagal menghubungkan wallet: ' + ambilPesanError(error), 'error');
  }
}

async function gantiAkunWallet() {
  try {
    if (!window.ethereum) throw new Error('MetaMask belum terpasang.');
    await window.ethereum.request({
      method: 'wallet_requestPermissions',
      params: [{ eth_accounts: {} }],
    });
    await hubungkanWallet(false);
  } catch (error) {
    tampilkanPesan('Gagal mengganti akun: ' + ambilPesanError(error), 'error');
  }
}

function jumlahValid(nilai, nama) {
  const jumlah = Number(nilai);
  if (!Number.isSafeInteger(jumlah) || jumlah < 1) throw new Error(nama + ' harus bilangan bulat lebih dari nol.');
  return BigInt(jumlah);
}

ambil('formConfig').addEventListener('submit', async event => {
  event.preventDefault();
  const alamatInput = ambil('inputContractAddress').value.trim();
  if (!inisialisasiKontrak(alamatInput)) {
    tampilkanPesan('Format alamat kontrak tidak valid.', 'error');
    return;
  }
  localStorage.setItem(STORAGE_KEY_CONTRACT, alamatKontrakAktif);
  const ok = await verifikasiKontrakKompatibel();
  if (!ok) return;
  await muatData();
  if (window.ethereum) {
    const akun = await new ethers.BrowserProvider(window.ethereum).send('eth_accounts', []);
    if (akun.length) await hubungkanWallet(true);
  }
  tampilkanPesan('Kontrak berhasil dihubungkan.');
});

ambil('btnResetContract').addEventListener('click', async () => {
  localStorage.removeItem(STORAGE_KEY_CONTRACT);
  ambil('inputContractAddress').value = '';
  inisialisasiKontrak(dapatkanAlamatKontrakAwal());
  setPeran('pengunjung');
  await muatData();
});

ambil('formDaftar').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const kode = ambil('kodePenerima').value.trim();
    const alamat = ethers.getAddress(ambil('alamatPenerima').value.trim());
    const jenis = ambil('jenisBantuan').value.trim();
    const hak = jumlahValid(ambil('hakBantuan').value, 'Jumlah hak');
    if (!kode || !jenis) throw new Error('Kode dan jenis bantuan wajib diisi.');
    if (/\d{16}/.test(kode.replace(/[\s.-]/g, ''))) throw new Error('Jangan gunakan NIK. Gunakan kode seperti PNR-001.');
    const sukses = await kirimTransaksi(
      ambil('btnDaftar'),
      'daftarkanPenerima',
      [kode, alamat, jenis, hak],
      'Penerima dan hak bantuan berhasil dicatat.',
      'Daftarkan & tetapkan hak'
    );
    if (sukses) {
      ambil('formDaftar').reset();
      ambil('alamatPenerima').value = DEFAULT_RECIPIENT_ADDRESS;
    }
  } catch (error) {
    tampilkanPesan('Data tidak valid: ' + ambilPesanError(error), 'error');
  }
});

ambil('pilihPenerimaHak').addEventListener('change', event => {
  if (event.target.value) ambil('alamatHak').value = event.target.value;
});

ambil('formHak').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const alamat = ethers.getAddress(ambil('alamatHak').value.trim());
    const jenis = ambil('jenisHak').value.trim();
    const hak = jumlahValid(ambil('jumlahHak').value, 'Jumlah hak');
    if (!jenis) throw new Error('Jenis bantuan wajib diisi.');
    const sukses = await kirimTransaksi(
      ambil('btnHak'),
      'tetapkanBantuan',
      [alamat, jenis, hak],
      'Hak bantuan tambahan berhasil ditetapkan.',
      'Tetapkan bantuan'
    );
    if (sukses) {
      ambil('formHak').reset();
      ambil('alamatHak').value = DEFAULT_RECIPIENT_ADDRESS;
    }
  } catch (error) {
    tampilkanPesan('Data tidak valid: ' + ambilPesanError(error), 'error');
  }
});

ambil('formSalur').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const id = Number(ambil('pilihBantuan').value);
    if (!Number.isSafeInteger(id) || id < 1) throw new Error('Pilih data bantuan terlebih dahulu.');
    const jumlah = jumlahValid(ambil('jumlahDisalurkan').value, 'Jumlah penyaluran');
    const sukses = await kirimTransaksi(
      ambil('btnSalur'),
      'catatPenyaluran',
      [id, jumlah],
      'Penyaluran dicatat dan menunggu konfirmasi penerima.',
      'Catat penyaluran'
    );
    if (sukses) ambil('jumlahDisalurkan').value = '';
  } catch (error) {
    tampilkanPesan('Data tidak valid: ' + ambilPesanError(error), 'error');
  }
});

ambil('formBatal').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const id = Number(ambil('pilihBatal').value);
    if (!Number.isSafeInteger(id) || id < 1) throw new Error('Pilih hak bantuan terlebih dahulu.');
    const sukses = await kirimTransaksi(
      ambil('btnBatal'),
      'batalkanHak',
      [id],
      'Hak bantuan dibatalkan.',
      'Batalkan hak bantuan'
    );
    if (sukses) ambil('formBatal').reset();
  } catch (error) {
    tampilkanPesan('Pembatalan gagal: ' + ambilPesanError(error), 'error');
  }
});

ambil('pilihLaporan').addEventListener('change', perbaruiDetailLaporanAdmin);

ambil('aksiLaporan').addEventListener('change', () => {
  ambil('blokPerbaiki').hidden = ambil('aksiLaporan').value !== 'perbaiki';
});

ambil('formLaporan').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const id = Number(ambil('pilihLaporan').value);
    if (!Number.isSafeInteger(id) || id < 1) throw new Error('Pilih laporan terlebih dahulu.');
    const aksi = ambil('aksiLaporan').value;
    if (aksi === 'perbaiki') {
      const jumlahBaru = jumlahValid(ambil('jumlahPerbaikan').value, 'Jumlah baru');
      const catatan = ambil('catatanPerbaikan').value.trim();
      const sukses = await kirimTransaksi(
        ambil('btnSelesaikan'),
        'perbaikiPenyaluran',
        [id, jumlahBaru, catatan],
        'Penyaluran diperbaiki dan menunggu konfirmasi ulang penerima.',
        'Simpan tindakan'
      );
      if (sukses) {
        ambil('formLaporan').reset();
        ambil('blokPerbaiki').hidden = false;
      }
    } else {
      const sukses = await kirimTransaksi(
        ambil('btnSelesaikan'),
        'batalkanHak',
        [id],
        'Penyaluran dibatalkan setelah laporan.',
        'Simpan tindakan'
      );
      if (sukses) {
        ambil('formLaporan').reset();
        ambil('blokPerbaiki').hidden = false;
      }
    }
  } catch (error) {
    tampilkanPesan('Tindakan gagal: ' + ambilPesanError(error), 'error');
  }
});

ambil('formAjukan').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const kodeUsulan = peran === 'penerima' ? '' : ambil('kodeUsulan').value.trim();
    const jenis = ambil('jenisUsulan').value.trim();
    const catatan = ambil('catatanUsulan').value.trim();
    if (peran !== 'penerima' && !kodeUsulan) throw new Error('Kode usulan wajib diisi.');
    if (/\d{16}/.test(kodeUsulan.replace(/[\s.-]/g, ''))) throw new Error('Jangan gunakan NIK. Gunakan kode seperti PNR-102.');
    if (!jenis) throw new Error('Jenis bantuan wajib diisi.');
    const sukses = await kirimTransaksi(
      ambil('btnAjukan'),
      'ajukanBantuan',
      [kodeUsulan, jenis, catatan],
      'Pengajuan dicatat ke blockchain.',
      'Kirim pengajuan'
    );
    if (sukses) ambil('formAjukan').reset();
  } catch (error) {
    tampilkanPesan('Pengajuan gagal: ' + ambilPesanError(error), 'error');
  }
});

ambil('btnSalinAlamat').addEventListener('click', async () => {
  if (!alamatAktif) return;
  try {
    await navigator.clipboard.writeText(alamatAktif);
    tampilkanPesan('Alamat disalin: ' + alamatAktif);
  } catch {
    tampilkanPesan('Alamat wallet: ' + alamatAktif);
  }
});

ambil('btnConnect').addEventListener('click', () => {
  if (peran === 'pengunjung') hubungkanWallet(false);
  else setPeran('pengunjung');
});
ambil('btnSwitchAccount').addEventListener('click', gantiAkunWallet);
ambil('cari').addEventListener('input', tampilkanRiwayat);

if (window.ethereum) {
  window.ethereum.on('accountsChanged', akun => {
    if (!akun.length) setPeran('pengunjung');
    else hubungkanWallet(true);
  });
  window.ethereum.on('chainChanged', () => window.location.reload());
}

(async function mulai() {
  if (DEFAULT_RECIPIENT_ADDRESS) {
    ambil('alamatPenerima').value = DEFAULT_RECIPIENT_ADDRESS;
    ambil('alamatHak').value = DEFAULT_RECIPIENT_ADDRESS;
  }
  const alamatAwal = dapatkanAlamatKontrakAwal();
  if (!inisialisasiKontrak(alamatAwal)) {
    await muatData();
    return;
  }
  const kompatibel = await verifikasiKontrakKompatibel();
  if (!kompatibel) {
    tampilkanBelumDikonfigurasi();
    return;
  }
  await muatData();
  if (window.ethereum) {
    const akunTersedia = await new ethers.BrowserProvider(window.ethereum).send('eth_accounts', []);
    if (akunTersedia.length) await hubungkanWallet(true);
  }
})();
