import { buildApiUrl } from "../services/api";
import i18n from "../i18n/i18n";

const BASE_URL = "/api/auth";

async function postAuth(path, body, fallbackError) {
    let res;
    try {
        res = await fetch(buildApiUrl(`${BASE_URL}${path}`), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
    } catch (fetchErr) {
        const msg = String(fetchErr?.message || "");
        const isNetwork =
            fetchErr?.name === "TypeError" ||
            msg.includes("fetch") ||
            msg.includes("Failed to fetch") ||
            msg.includes("NetworkError");
        throw new Error(
            isNetwork
                ? i18n.t("common.states.error.network")
                : msg || fallbackError,
            { cause: fetchErr }
        );
    }
    const text = await res.text();
    let result = {};
    try {
        result = text ? JSON.parse(text) : {};
    } catch (e) {
        console.error("Phản hồi không phải JSON:", text);
    }
    if (!res.ok) {
        throw Object.assign(new Error(result.message || fallbackError), { status: res.status, data: result });
    }
    return result;
}

/**
 * ĐĂNG NHẬP
 */
export const loginAPI = async (data) => {
    try {
        return await postAuth(
            "/login",
            { email: data.email, password: data.password },
            i18n.t("apiErrors.auth.login")
        );
    } catch (error) {
        console.error("Lỗi Login API:", error.message);
        throw error;
    }
};

// Đổi mã dùng một lần từ URL callback (đăng nhập Google/Facebook) lấy JWT; không để token nằm trên URL.
export const exchangeOAuthCodeAPI = async (code) => {
    const result = await postAuth("/oauth/exchange", { code }, i18n.t("apiErrors.auth.oauthCode"));
    if (!result.token) throw new Error(i18n.t("apiErrors.auth.oauthCode"));
    return result.token;
};

export const fetchMeAPI = async (token) => {
    const res = await fetch(buildApiUrl(`${BASE_URL}/me`), {
        headers: {
            Authorization: `Bearer ${token}`,
        },
    });

    const result = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(result.message || i18n.t("auth.callback.noAccountInfo"));
    }
    return result;
};

export const fetchSocialRegistrationProfileAPI = async (token) => {
    const res = await fetch(buildApiUrl(`${BASE_URL}/social-registration?token=${encodeURIComponent(token)}`));
    const result = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(result.message || i18n.t("auth.register.errors.socialProfile"));
    }
    return result;
};

/**
 * ĐĂNG KÝ
 */
export const registerAPI = async (data) => {
    try {
        const clanId = Number(String(data.clan_id ?? "").trim());
        if (!Number.isInteger(clanId) || clanId <= 0) {
            throw new Error(i18n.t("auth.register.errors.clanIdInvalid"));
        }

        const payload = {
            email: data.email,
            password: data.password,
            display_name: data.display_name,
            first_name: data.first_name,
            middle_name: data.middle_name || "",
            surname: data.surname,
            birth_date: data.birth_date,
            gender: Number(data.gender) || 1,
            hometown: data.hometown,
            clan_id: clanId,
            social_registration_token: data.social_registration_token || undefined,
        };

        return await postAuth("/register", payload, i18n.t("apiErrors.auth.register"));
    } catch (error) {
        console.error("Lỗi Register API:", error.message);
        throw error;
    }
};

/**
 * ĐĂNG KÝ DÒNG HỌ MỚI (CLAN)
 */
export const registerClanAPI = async (data) => {
    try {
        return await postAuth(
            "/register-clan",
            {
                clan_name: data.clan_name,
                chief_account_id: data.chief_account_id,
            },
            i18n.t("apiErrors.auth.registerClan")
        );
    } catch (error) {
        console.error("Lỗi registerClanAPI:", error.message);
        throw error;
    }
};

/**
 * ĐĂNG KÝ DÒNG HỌ + TÀI KHOẢN MANAGER
 */
export const registerClanManagerAPI = async (data) => {
    try {
        return await postAuth(
            "/register-clan-manager",
            {
                clan_name: data.clan_name,
                email: data.email,
                password: data.password,
                display_name: data.display_name,
                first_name: data.first_name,
                middle_name: data.middle_name,
                surname: data.surname,
                birth_date: data.birth_date,
                gender: Number(data.gender) || 1,
                hometown: data.hometown,
            },
            i18n.t("apiErrors.auth.registerClanManager")
        );
    } catch (error) {
        console.error("Lỗi registerClanManagerAPI:", error.message);
        throw error;
    }
};

export const requestPasswordResetAPI = async (email) =>
    postAuth("/forgot-password", { email }, i18n.t("apiErrors.auth.sendResetCode"));

export const resetPasswordWithCodeAPI = async ({ email, code, new_password }) =>
    postAuth("/reset-password", { email, code, new_password }, i18n.t("apiErrors.auth.resetPassword"));
