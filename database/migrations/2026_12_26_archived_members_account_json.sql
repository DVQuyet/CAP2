-- Chỉ giữ email dùng trong kho lưu trữ. Xóa cả mật khẩu, mốc đổi mật khẩu
-- và các trường xác thực khác có thể có trong bản sao cũ của accounts.
UPDATE archived_members
SET account_json = CASE
    WHEN JSON_TYPE(JSON_EXTRACT(account_json, '$.email')) = 'STRING'
        THEN JSON_OBJECT('email', JSON_EXTRACT(account_json, '$.email'))
    ELSE JSON_OBJECT()
END;
