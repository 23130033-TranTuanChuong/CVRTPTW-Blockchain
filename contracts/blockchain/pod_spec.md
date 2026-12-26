#Quy ước băm PoD, event & trạng thái
1. Các trường tham gia tính podHash: orderId, senderId, driverId, receiverId, evidenceFilesHash (hash gộp ảnh/biên bản off-chain), deliveredAt, timeWindowStatus (ON_TIME | EARLY_WAIT | LATE_VIOLATION | UNKNOWN).

2. Quy ước lưu trữ: Dữ liệu nặng (ảnh, GPS log, chi tiết đơn) nằm off-chain; on-chain chỉ lưu bytes32 podHash, uint8 confirmationsMask (hoặc cờ xác nhận 3 bên), uint256 recordedAt, bool disputed.

3. Events tối thiểu:

PodRecorded(bytes32 indexed orderKey, bytes32 podHash, address relayer, uint256 timestamp)

PodConfirmed(bytes32 indexed orderKey, uint8 roleMask, uint256 timestamp)

PodDisputed(bytes32 indexed orderKey, bytes32 reasonHash, uint256 timestamp)

4. Quy tắc đối chiếu: Backend tính lại candidateHash từ dữ liệu off-chain rồi so sánh candidateHash == onChainPodHash.
