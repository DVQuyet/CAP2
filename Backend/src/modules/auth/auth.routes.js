const express = require('express');
const router = express.Router();
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const FacebookStrategy = require('passport-facebook').Strategy;
const authController = require('./auth.controller');
const clanController = require('../clan/clan.controller');
const schemas = require('../../shared/validation/schemas');
const {
    loginRateLimit,
    registerRateLimit,
    forgotPasswordRateLimit,
    resetPasswordRateLimit,
    oauthExchangeRateLimit,
} = require('../../middleware/authRateLimit');
const { createOAuthCode } = require('./oauthCodeStore');
const { verifyToken } = require('../../middleware/authMiddleware');
const { finishSocialLink } = require('../invitations/invitationActivation.controller');
const {
    buildOAuthRedirectUrl,
    handleSocialLogin, isProviderEmailVerified,
} = require('./socialAuth.service');

function getBackendUrl() {
    return String(
        process.env.BACKEND_URL ||
        process.env.BACKEND_PUBLIC_URL ||
        process.env.PUBLIC_API_URL ||
        'http://localhost:3000'
    ).replace(/\/$/, '');
}

function getCallbackUrl(provider) {
    const envKey = provider === 'google' ? 'GOOGLE_CALLBACK_URL' : 'FACEBOOK_CALLBACK_URL';
    return process.env[envKey] || `${getBackendUrl()}/api/auth/${provider}/callback`;
}

const getProfileEmail = (profile) => profile?.emails?.[0]?.value || '';
const getProfileAvatar = (profile) => profile?.photos?.[0]?.value || '';

function parseScopeList(value) {
    return String(value || '')
        .split(/[,\s]+/)
        .map((item) => item.trim())
        .filter(Boolean);
}

const facebookScopes = parseScopeList(process.env.FACEBOOK_AUTH_SCOPE);
const facebookAuthOptions = facebookScopes.length
    ? { scope: facebookScopes, session: false }
    : { session: false };

const oauthConfigured = {
    google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    facebook: Boolean(process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET),
};

if (oauthConfigured.google) {
    passport.use(new GoogleStrategy(
        {
            clientID: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
            callbackURL: getCallbackUrl('google'),
        },
        async (_accessToken, _refreshToken, profile, done) => {
            try {
                const result = await handleSocialLogin({
                    provider: 'google',
                    providerId: profile.id,
                    email: getProfileEmail(profile), emailVerified: isProviderEmailVerified('google', profile),
                    fullName: profile.displayName,
                    avatarUrl: getProfileAvatar(profile),
                });
                done(null, result);
            } catch (error) {
                done(error);
            }
        }
    ));
}

if (oauthConfigured.facebook) {
    passport.use(new FacebookStrategy(
        {
            clientID: process.env.FACEBOOK_APP_ID,
            clientSecret: process.env.FACEBOOK_APP_SECRET,
            callbackURL: getCallbackUrl('facebook'),
            profileFields: ['id', 'displayName', 'emails', 'photos'],
        },
        async (_accessToken, _refreshToken, profile, done) => {
            try {
                const email = getProfileEmail(profile);
                if (!email) {
                    const error = new Error('Không lấy được email từ Facebook. Vui lòng dùng Google hoặc tài khoản thường.');
                    error.code = 'FACEBOOK_EMAIL_REQUIRED';
                    throw error;
                }

                const result = await handleSocialLogin({
                    provider: 'facebook',
                    providerId: profile.id,
                    email, emailVerified: isProviderEmailVerified('facebook', profile),
                    fullName: profile.displayName,
                    avatarUrl: getProfileAvatar(profile),
                });
                done(null, result);
            } catch (error) {
                done(error);
            }
        }
    ));
}

function requireOAuthConfig(provider) {
    return (req, res, next) => {
        if (oauthConfigured[provider]) return next();
        return res.status(503).json({
            success: false,
            message: `${provider} OAuth chưa được cấu hình trên máy chủ.`,
        });
    };
}

function oauthCallback(provider) {
    return (req, res, next) => {
        if (!oauthConfigured[provider]) {
            return res.redirect(buildOAuthRedirectUrl({
                error: `${provider}_not_configured`,
                message: `${provider} OAuth chưa được cấu hình trên máy chủ.`,
            }));
        }

        return passport.authenticate(provider, { session: false }, async (error, result) => {
            if (error) {
                console.error(`${provider} OAuth callback error:`, error);
                return res.redirect(buildOAuthRedirectUrl({
                    error: error.code || 'oauth_failed',
                    message: 'Đăng nhập mạng xã hội thất bại.',
                }));
            }
            if (result?.accountPending) return res.redirect(buildOAuthRedirectUrl(result));
            if (!result?.token) {
                if (result?.requiresRegistration && result?.socialRegistrationToken) {
                    return res.redirect(buildOAuthRedirectUrl({
                        mode: 'register',
                        socialRegistrationToken: result.socialRegistrationToken,
                    }));
                }
                if (result?.accountDisabled) {
                    return res.redirect(buildOAuthRedirectUrl({
                        error: result.code || 'account_disabled',
                        message: result.message || 'Tài khoản không thể đăng nhập.',
                    }));
                }
                return res.redirect(buildOAuthRedirectUrl({ error: 'oauth_failed', message: 'Đăng nhập mạng xã hội thất bại.' }));
            }
            // Lần đầu gắn vào tài khoản có sẵn: token cũ đã bị thu hồi, ngắt luôn các kết nối realtime đang mở bằng token đó.
            if (result.passwordVoided) await finishSocialLink(req, result);
            return res.redirect(buildOAuthRedirectUrl({ code: createOAuthCode(result.token) }));
        })(req, res, next);
    };
}

router.post('/register', registerRateLimit, schemas.register, authController.register);
router.post('/login', loginRateLimit, schemas.login, authController.login);
router.get('/google', requireOAuthConfig('google'), passport.authenticate('google', { scope: ['profile', 'email'], session: false }));
router.get('/google/callback', oauthCallback('google'));
router.get('/facebook', requireOAuthConfig('facebook'), passport.authenticate('facebook', facebookAuthOptions));
router.get('/facebook/callback', oauthCallback('facebook'));
router.post('/oauth/exchange', oauthExchangeRateLimit, schemas.oauthExchange, authController.exchangeOAuthCode);
router.get('/media-token', verifyToken, authController.getMediaToken);
router.get('/me', authController.me);
router.get('/social-registration', authController.getSocialRegistrationProfile);
router.post('/forgot-password', forgotPasswordRateLimit, schemas.forgotPassword, authController.requestPasswordReset);
router.post('/reset-password', resetPasswordRateLimit, schemas.resetPassword, authController.resetPasswordWithCode);
// Client cũ không được chỉ định tài khoản có sẵn làm trưởng họ.
router.post('/register-clan', (_req, res) => res.status(410).json({ success: false, code: 'ROUTE_GONE' }));
router.post('/register-clan-manager', registerRateLimit, schemas.registerClanWithManager, clanController.registerClanWithManager);

module.exports = router;
