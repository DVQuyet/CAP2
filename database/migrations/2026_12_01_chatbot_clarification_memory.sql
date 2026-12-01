-- L10: câu hỏi lại đang chờ trả lời và lựa chọn đã nhớ của trợ lý, lưu DB thay cho Map trong tiến trình
-- (Render ngủ hoặc khởi động lại thì không mất). Chạy một lần qua npm run migrate; không ALTER bảng có sẵn.

-- Mỗi hội thoại có tối đa một câu đang chờ: ghi mới thì đè câu cũ. payload: { kind, intent, subject, message, options[], ... }.
CREATE TABLE IF NOT EXISTS chatbot_pending_clarifications (
  account_id INT NOT NULL,
  conversation_id INT NOT NULL,
  payload JSON NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (account_id, conversation_id),
  KEY idx_chatbot_pending_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Lựa chọn lâu dài theo tài khoản, vd pref_key = 'kin_order_interp', pref_value = 'south' | 'north'
-- (cách hiểu "chú năm" theo Nam Bộ hay Bắc Bộ). Tên cột tránh từ khóa key/value của SQL.
CREATE TABLE IF NOT EXISTS chatbot_preferences (
  account_id INT NOT NULL,
  pref_key VARCHAR(80) NOT NULL,
  pref_value VARCHAR(255) NOT NULL,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (account_id, pref_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
