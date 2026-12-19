// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract BantuanSosial {
    string public constant VERSI_KONTRAK = "BantuanSosial-v2";
    address public immutable admin;

    enum StatusBantuan {
        HakDitetapkan,      // 0
        MenungguKonfirmasi, // 1
        Dikonfirmasi,       // 2
        Dilaporkan,         // 3
        Dibatalkan          // 4
    }

    enum StatusPengajuan {
        Menunggu,           // 0
        Disetujui,          // 1
        Ditolak,            // 2
        Dibatalkan          // 3
    }

    struct Penerima {
        bool terdaftar;
        string kodePenerima;
        uint256[] daftarIdBantuan;
        uint256[] daftarIdPengajuan;
    }

    struct DataBantuan {
        uint256 id;
        address alamatPenerima;
        string kodePenerima;
        string jenisBantuan;
        uint256 jumlahHak;
        uint256 jumlahDisalurkan;
        uint256 waktuPenetapan;
        uint256 waktuPenyaluran;
        uint256 waktuKonfirmasi;
        StatusBantuan statusBantuan;
        string catatanLaporan;
    }

    struct PengajuanBantuan {
        uint256 id;
        address pemohon;
        string kodeUsulan;
        string jenisBantuan;
        string catatanPemohon;
        uint256 waktuPengajuan;
        StatusPengajuan status;
        uint256 idBantuanTerkait;
        string catatanAdmin;
    }

    mapping(address => Penerima) private _dataPenerima;
    mapping(bytes32 => address) private _alamatBerdasarkanKode;
    mapping(address => bool) private _punyaPengajuanMenunggu;

    address[] private _daftarAlamatPenerima;
    DataBantuan[] private _daftarBantuan;
    PengajuanBantuan[] private _daftarPengajuan;

    uint256 public jumlahPenerima;
    uint256 public jumlahPenyaluran;
    uint256 public totalDisalurkan;

    event PenerimaDidaftarkan(address indexed alamatPenerima, string kodePenerima);
    event PengajuanDibuat(
        uint256 indexed idPengajuan,
        address indexed pemohon,
        string kodeUsulan,
        string jenisBantuan
    );
    event PengajuanDisetujui(
        uint256 indexed idPengajuan,
        uint256 indexed idBantuan,
        address indexed pemohon
    );
    event PengajuanDitolak(uint256 indexed idPengajuan, address indexed pemohon, string alasan);
    event PengajuanDibatalkanPemohon(uint256 indexed idPengajuan, address indexed pemohon);
    event HakBantuanDitetapkan(
        uint256 indexed idBantuan,
        address indexed alamatPenerima,
        string jenisBantuan,
        uint256 jumlahHak
    );
    event PenyaluranDicatat(
        uint256 indexed idBantuan,
        address indexed alamatPenerima,
        uint256 jumlahDisalurkan
    );
    event PenerimaanDikonfirmasi(uint256 indexed idBantuan, address indexed alamatPenerima);
    event KetidaksesuaianDilaporkan(
        uint256 indexed idBantuan,
        address indexed alamatPenerima,
        string alasan
    );
    event PenyaluranDiperbaiki(
        uint256 indexed idBantuan,
        address indexed alamatPenerima,
        uint256 jumlahDisalurkanBaru
    );
    event HakBantuanDibatalkan(uint256 indexed idBantuan, address indexed alamatPenerima);

    modifier hanyaAdmin() {
        require(msg.sender == admin, "Hanya admin yang dapat melakukan tindakan ini");
        _;
    }

    constructor() {
        admin = 0xc068d999FA0b5888b3d39eE441790754888034b9;
    }

    function daftarkanPenerima(
        string calldata kodePenerima,
        address alamatPenerima,
        string calldata jenisBantuan,
        uint256 jumlahHak
    ) external hanyaAdmin returns (uint256 idBantuan) {
        require(alamatPenerima != address(0), "Alamat penerima tidak boleh kosong");
        require(alamatPenerima != admin, "Admin tidak boleh mendaftarkan wallet sendiri sebagai penerima");
        require(!_dataPenerima[alamatPenerima].terdaftar, "Wallet sudah terdaftar");
        require(bytes(jenisBantuan).length > 0 && bytes(jenisBantuan).length <= 40, "Jenis bantuan tidak valid");
        require(jumlahHak > 0, "Jumlah hak harus lebih dari nol");

        _daftarkanPenerimaInternal(alamatPenerima, kodePenerima);
        idBantuan = _tetapkanBantuan(alamatPenerima, jenisBantuan, jumlahHak);
    }

    function tetapkanBantuan(
        address alamatPenerima,
        string calldata jenisBantuan,
        uint256 jumlahHak
    ) external hanyaAdmin returns (uint256 idBantuan) {
        require(_dataPenerima[alamatPenerima].terdaftar, "Penerima belum terdaftar");
        require(bytes(jenisBantuan).length > 0 && bytes(jenisBantuan).length <= 40, "Jenis bantuan tidak valid");
        require(jumlahHak > 0, "Jumlah hak harus lebih dari nol");

        idBantuan = _tetapkanBantuan(alamatPenerima, jenisBantuan, jumlahHak);
    }

    // Akun user biasa dapat mengajukan permohonan langsung tanpa mengubah alamat di kode.
    function ajukanBantuan(
        string calldata kodeUsulan,
        string calldata jenisBantuan,
        string calldata catatan
    ) external returns (uint256 idPengajuan) {
        require(msg.sender != admin, "Admin tidak dapat mengajukan bantuan sebagai penerima");
        require(!_punyaPengajuanMenunggu[msg.sender], "Masih ada pengajuan yang menunggu keputusan admin");
        require(bytes(jenisBantuan).length > 0 && bytes(jenisBantuan).length <= 40, "Jenis bantuan tidak valid");
        require(bytes(catatan).length <= 160, "Catatan maksimal 160 karakter");

        string memory kodeFinal;
        if (_dataPenerima[msg.sender].terdaftar) {
            kodeFinal = _dataPenerima[msg.sender].kodePenerima;
        } else {
            require(bytes(kodeUsulan).length > 0 && bytes(kodeUsulan).length <= 32, "Kode usulan tidak valid");
            bytes32 hashKode = keccak256(bytes(kodeUsulan));
            require(_alamatBerdasarkanKode[hashKode] == address(0), "Kode penerima sudah digunakan");
            kodeFinal = kodeUsulan;
        }

        idPengajuan = _daftarPengajuan.length + 1;
        _daftarPengajuan.push(
            PengajuanBantuan({
                id: idPengajuan,
                pemohon: msg.sender,
                kodeUsulan: kodeFinal,
                jenisBantuan: jenisBantuan,
                catatanPemohon: catatan,
                waktuPengajuan: block.timestamp,
                status: StatusPengajuan.Menunggu,
                idBantuanTerkait: 0,
                catatanAdmin: ""
            })
        );

        _dataPenerima[msg.sender].daftarIdPengajuan.push(idPengajuan);
        _punyaPengajuanMenunggu[msg.sender] = true;

        emit PengajuanDibuat(idPengajuan, msg.sender, kodeFinal, jenisBantuan);
    }

    function setujuiPengajuan(
        uint256 idPengajuan,
        string calldata jenisBantuanFinal,
        uint256 jumlahHak
    ) external hanyaAdmin returns (uint256 idBantuan) {
        PengajuanBantuan storage pengajuan = _ambilPengajuanDenganId(idPengajuan);
        require(pengajuan.status == StatusPengajuan.Menunggu, "Pengajuan sudah diproses");
        require(bytes(jenisBantuanFinal).length > 0 && bytes(jenisBantuanFinal).length <= 40, "Jenis bantuan tidak valid");
        require(jumlahHak > 0, "Jumlah hak harus lebih dari nol");

        address pemohon = pengajuan.pemohon;
        if (!_dataPenerima[pemohon].terdaftar) {
            _daftarkanPenerimaInternal(pemohon, pengajuan.kodeUsulan);
        }

        _punyaPengajuanMenunggu[pemohon] = false;
        idBantuan = _tetapkanBantuan(pemohon, jenisBantuanFinal, jumlahHak);
        pengajuan.status = StatusPengajuan.Disetujui;
        pengajuan.idBantuanTerkait = idBantuan;

        emit PengajuanDisetujui(idPengajuan, idBantuan, pemohon);
    }

    function tolakPengajuan(uint256 idPengajuan, string calldata alasan) external hanyaAdmin {
        PengajuanBantuan storage pengajuan = _ambilPengajuanDenganId(idPengajuan);
        require(pengajuan.status == StatusPengajuan.Menunggu, "Pengajuan sudah diproses");
        require(bytes(alasan).length > 0 && bytes(alasan).length <= 160, "Alasan penolakan wajib diisi");

        _punyaPengajuanMenunggu[pengajuan.pemohon] = false;
        pengajuan.status = StatusPengajuan.Ditolak;
        pengajuan.catatanAdmin = alasan;

        emit PengajuanDitolak(idPengajuan, pengajuan.pemohon, alasan);
    }

    function batalkanPengajuanSaya(uint256 idPengajuan) external {
        PengajuanBantuan storage pengajuan = _ambilPengajuanDenganId(idPengajuan);
        require(pengajuan.pemohon == msg.sender, "Pengajuan ini bukan milik wallet Anda");
        require(pengajuan.status == StatusPengajuan.Menunggu, "Pengajuan sudah diproses admin");

        _punyaPengajuanMenunggu[msg.sender] = false;
        pengajuan.status = StatusPengajuan.Dibatalkan;
        pengajuan.catatanAdmin = "Dibatalkan oleh pemohon";

        emit PengajuanDibatalkanPemohon(idPengajuan, msg.sender);
    }

    function catatPenyaluran(uint256 idBantuan, uint256 jumlahDisalurkan) external hanyaAdmin {
        DataBantuan storage bantuan = _ambilBantuanDenganId(idBantuan);
        require(bantuan.statusBantuan == StatusBantuan.HakDitetapkan, "Penyaluran sudah dicatat atau dibatalkan");
        require(jumlahDisalurkan > 0, "Jumlah penyaluran harus lebih dari nol");
        require(jumlahDisalurkan <= bantuan.jumlahHak, "Penyaluran melebihi jumlah hak");

        bantuan.jumlahDisalurkan = jumlahDisalurkan;
        bantuan.waktuPenyaluran = block.timestamp;
        bantuan.statusBantuan = StatusBantuan.MenungguKonfirmasi;
        jumlahPenyaluran += 1;
        totalDisalurkan += jumlahDisalurkan;

        emit PenyaluranDicatat(idBantuan, bantuan.alamatPenerima, jumlahDisalurkan);
    }

    function konfirmasiPenerimaan(uint256 idBantuan) external {
        DataBantuan storage bantuan = _ambilBantuanDenganId(idBantuan);
        require(bantuan.alamatPenerima == msg.sender, "Bantuan ini bukan milik wallet Anda");
        require(
            bantuan.statusBantuan == StatusBantuan.MenungguKonfirmasi,
            "Bantuan belum disalurkan atau sudah diproses"
        );

        bantuan.statusBantuan = StatusBantuan.Dikonfirmasi;
        bantuan.waktuKonfirmasi = block.timestamp;
        emit PenerimaanDikonfirmasi(idBantuan, msg.sender);
    }

    function laporkanKetidaksesuaian(uint256 idBantuan, string calldata alasan) external {
        DataBantuan storage bantuan = _ambilBantuanDenganId(idBantuan);
        require(bantuan.alamatPenerima == msg.sender, "Bantuan ini bukan milik wallet Anda");
        require(
            bantuan.statusBantuan == StatusBantuan.MenungguKonfirmasi,
            "Bantuan belum disalurkan atau sudah diproses"
        );
        require(bytes(alasan).length > 0 && bytes(alasan).length <= 160, "Alasan ketidaksesuaian wajib diisi");

        bantuan.statusBantuan = StatusBantuan.Dilaporkan;
        bantuan.catatanLaporan = alasan;
        emit KetidaksesuaianDilaporkan(idBantuan, msg.sender, alasan);
    }

    function perbaikiPenyaluran(
        uint256 idBantuan,
        uint256 jumlahDisalurkanBaru,
        string calldata catatanPerbaikan
    ) external hanyaAdmin {
        DataBantuan storage bantuan = _ambilBantuanDenganId(idBantuan);
        require(bantuan.statusBantuan == StatusBantuan.Dilaporkan, "Bantuan tidak memiliki laporan yang perlu diperbaiki");
        require(jumlahDisalurkanBaru > 0 && jumlahDisalurkanBaru <= bantuan.jumlahHak, "Jumlah penyaluran tidak valid");
        require(bytes(catatanPerbaikan).length <= 160, "Catatan maksimal 160 karakter");

        totalDisalurkan = totalDisalurkan - bantuan.jumlahDisalurkan + jumlahDisalurkanBaru;
        bantuan.jumlahDisalurkan = jumlahDisalurkanBaru;
        bantuan.waktuPenyaluran = block.timestamp;
        bantuan.statusBantuan = StatusBantuan.MenungguKonfirmasi;
        bantuan.catatanLaporan = catatanPerbaikan;

        emit PenyaluranDiperbaiki(idBantuan, bantuan.alamatPenerima, jumlahDisalurkanBaru);
    }

    function batalkanHak(uint256 idBantuan) external hanyaAdmin {
        DataBantuan storage bantuan = _ambilBantuanDenganId(idBantuan);
        require(
            bantuan.statusBantuan == StatusBantuan.HakDitetapkan ||
                bantuan.statusBantuan == StatusBantuan.Dilaporkan,
            "Hak hanya dapat dibatalkan sebelum disalurkan atau setelah dilaporkan"
        );

        if (bantuan.statusBantuan == StatusBantuan.Dilaporkan) {
            totalDisalurkan -= bantuan.jumlahDisalurkan;
            jumlahPenyaluran -= 1;
            bantuan.jumlahDisalurkan = 0;
        }

        bantuan.statusBantuan = StatusBantuan.Dibatalkan;
        emit HakBantuanDibatalkan(idBantuan, bantuan.alamatPenerima);
    }

    function ambilDataPenerima(address alamatPenerima)
        external
        view
        returns (
            bool terdaftar,
            string memory kodePenerima,
            uint256 jumlahBantuan,
            bool punyaPengajuanMenunggu
        )
    {
        Penerima storage penerima = _dataPenerima[alamatPenerima];
        return (
            penerima.terdaftar,
            penerima.kodePenerima,
            penerima.daftarIdBantuan.length,
            _punyaPengajuanMenunggu[alamatPenerima]
        );
    }

    function daftarAlamatPenerima() external view returns (address[] memory) {
        return _daftarAlamatPenerima;
    }

    function jumlahBantuanTerdaftar() external view returns (uint256) {
        return _daftarBantuan.length;
    }

    function jumlahPengajuanTerdaftar() external view returns (uint256) {
        return _daftarPengajuan.length;
    }

    function jumlahBantuanPenerima(address alamatPenerima) external view returns (uint256) {
        return _dataPenerima[alamatPenerima].daftarIdBantuan.length;
    }

    function idBantuanPenerima(address alamatPenerima, uint256 urutan) external view returns (uint256) {
        return _dataPenerima[alamatPenerima].daftarIdBantuan[urutan];
    }

    function ambilBantuan(uint256 idBantuan) external view returns (DataBantuan memory) {
        return _ambilBantuanDenganId(idBantuan);
    }

    function ambilPengajuan(uint256 idPengajuan) external view returns (PengajuanBantuan memory) {
        return _ambilPengajuanDenganId(idPengajuan);
    }

    function _daftarkanPenerimaInternal(address alamatPenerima, string memory kodePenerima) private {
        require(bytes(kodePenerima).length > 0 && bytes(kodePenerima).length <= 32, "Kode penerima tidak valid");
        bytes32 hashKode = keccak256(bytes(kodePenerima));
        require(_alamatBerdasarkanKode[hashKode] == address(0), "Kode penerima sudah digunakan");

        Penerima storage penerima = _dataPenerima[alamatPenerima];
        penerima.terdaftar = true;
        penerima.kodePenerima = kodePenerima;
        _alamatBerdasarkanKode[hashKode] = alamatPenerima;
        _daftarAlamatPenerima.push(alamatPenerima);
        jumlahPenerima += 1;

        emit PenerimaDidaftarkan(alamatPenerima, kodePenerima);
    }

    function _tetapkanBantuan(
        address alamatPenerima,
        string calldata jenisBantuan,
        uint256 jumlahHak
    ) private returns (uint256 idBantuan) {
        Penerima storage penerima = _dataPenerima[alamatPenerima];
        idBantuan = _daftarBantuan.length + 1;
        _daftarBantuan.push(
            DataBantuan({
                id: idBantuan,
                alamatPenerima: alamatPenerima,
                kodePenerima: penerima.kodePenerima,
                jenisBantuan: jenisBantuan,
                jumlahHak: jumlahHak,
                jumlahDisalurkan: 0,
                waktuPenetapan: block.timestamp,
                waktuPenyaluran: 0,
                waktuKonfirmasi: 0,
                statusBantuan: StatusBantuan.HakDitetapkan,
                catatanLaporan: ""
            })
        );
        penerima.daftarIdBantuan.push(idBantuan);
        emit HakBantuanDitetapkan(idBantuan, alamatPenerima, jenisBantuan, jumlahHak);
    }

    function _ambilBantuanDenganId(uint256 idBantuan) private view returns (DataBantuan storage bantuan) {
        require(idBantuan > 0 && idBantuan <= _daftarBantuan.length, "ID bantuan tidak ditemukan");
        return _daftarBantuan[idBantuan - 1];
    }

    function _ambilPengajuanDenganId(uint256 idPengajuan) private view returns (PengajuanBantuan storage) {
        require(idPengajuan > 0 && idPengajuan <= _daftarPengajuan.length, "ID pengajuan tidak ditemukan");
        return _daftarPengajuan[idPengajuan - 1];
    }
}
