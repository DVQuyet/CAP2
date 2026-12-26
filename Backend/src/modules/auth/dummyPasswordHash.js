// Mã băm giả (cùng độ khó với mã băm thật): khi không có gì để so vẫn tốn đúng một lần bcrypt, để thời gian trả lời
// không cho biết email nào có tài khoản.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

let dummyHash = null;
const dummyPasswordHash = () => (dummyHash ||= bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 10));

module.exports = { dummyPasswordHash };
