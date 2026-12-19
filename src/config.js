
export const ADMIN_ADDRESS = '0xc068d999FA0b5888b3d39eE441790754888034b9';
export const DEFAULT_RECIPIENT_ADDRESS = '0xfA499880049A65E819Ba63B2304b1De293C60A6b';

export const EXPECTED_CONTRACT_VERSION = 'BantuanSosial-v2';


export const ABI = [
  'function VERSI_KONTRAK() view returns (string)',
  'function admin() view returns (address)',
  'function jumlahPenerima() view returns (uint256)',
  'function jumlahPenyaluran() view returns (uint256)',
  'function totalDisalurkan() view returns (uint256)',
  'function daftarAlamatPenerima() view returns (address[])',
  'function jumlahBantuanTerdaftar() view returns (uint256)',
  'function jumlahPengajuanTerdaftar() view returns (uint256)',
  'function jumlahBantuanPenerima(address alamatPenerima) view returns (uint256)',
  'function idBantuanPenerima(address alamatPenerima, uint256 urutan) view returns (uint256)',
  'function ambilDataPenerima(address alamatPenerima) view returns (bool terdaftar, string kodePenerima, uint256 jumlahBantuan, bool punyaPengajuanMenunggu)',
  'function ambilBantuan(uint256 idBantuan) view returns (tuple(uint256 id, address alamatPenerima, string kodePenerima, string jenisBantuan, uint256 jumlahHak, uint256 jumlahDisalurkan, uint256 waktuPenetapan, uint256 waktuPenyaluran, uint256 waktuKonfirmasi, uint8 statusBantuan, string catatanLaporan))',
  'function ambilPengajuan(uint256 idPengajuan) view returns (tuple(uint256 id, address pemohon, string kodeUsulan, string jenisBantuan, string catatanPemohon, uint256 waktuPengajuan, uint8 status, uint256 idBantuanTerkait, string catatanAdmin))',
  'function daftarkanPenerima(string kodePenerima, address alamatPenerima, string jenisBantuan, uint256 jumlahHak) returns (uint256 idBantuan)',
  'function tetapkanBantuan(address alamatPenerima, string jenisBantuan, uint256 jumlahHak) returns (uint256 idBantuan)',
  'function ajukanBantuan(string kodeUsulan, string jenisBantuan, string catatan) returns (uint256 idPengajuan)',
  'function setujuiPengajuan(uint256 idPengajuan, string jenisBantuanFinal, uint256 jumlahHak) returns (uint256 idBantuan)',
  'function tolakPengajuan(uint256 idPengajuan, string alasan)',
  'function batalkanPengajuanSaya(uint256 idPengajuan)',
  'function catatPenyaluran(uint256 idBantuan, uint256 jumlahDisalurkan)',
  'function konfirmasiPenerimaan(uint256 idBantuan)',
  'function laporkanKetidaksesuaian(uint256 idBantuan, string alasan)',
  'function perbaikiPenyaluran(uint256 idBantuan, uint256 jumlahDisalurkanBaru, string catatanPerbaikan)',
  'function batalkanHak(uint256 idBantuan)',
];
