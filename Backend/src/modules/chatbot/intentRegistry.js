// Ý định mới (mục C, L15 của kế hoạch) đăng ký ở đây thay vì thêm nhánh vào chatbotController.js (file đã quá dài,
// không được dài thêm). Mỗi dòng: tên intent -> hàm handle(ctx) trả payload như các handler cũ (answer, intent, people...).
// ctx: { res, resolveNamedPerson(res, clanId, intent, names, currentMemberId), clanId, currentMemberId, accountId, message, parsed, context, planner, turn, memory }.
// Handler chỉ trả lời bằng dữ liệu đọc từ DB của đúng dòng họ và không vượt quyền người hỏi (CLAUDE.md).
const { handleCustomsKnowledge } = require('./customs/customsHandler');
const { handlePlanEvent } = require('./eventPlanHandler');
const { handleNamedDescendants } = require('./namedDescendantsHandler');

const HANDLERS = {
    customs_knowledge: handleCustomsKnowledge, // kiến thức lễ, giỗ, cách gọi họ hàng: kho soạn sẵn, ngoài kho nhờ LLM phong tục
    plan_event: handlePlanEvent, // lên kế hoạch giỗ, họp họ, tảo mộ, mừng thọ
    reverse_relationship: (ctx) => require('./reverseRelationshipHandler').handleReverseRelationship(ctx), // X gọi tôi là gì
    kinship_check: (ctx) => require('./kinshipCheckHandler').handleKinshipCheck(ctx), // Tôi có họ hàng với X không
    kinship_why: (ctx) => require('./kinshipWhyHandler').handleKinshipWhy(ctx), // vì sao tôi gọi X là chú
    family_side: (ctx) => require('./familySideHandler').handleFamilySide(ctx), // Bên nội/ngoại tôi có những ai
    named_descendants: handleNamedDescendants, // "Chắt của cụ Thành gồm những ai?" (L15)
    first_anniversary: (ctx) => require('./firstAnniversaryHandler').handleFirstAnniversary(ctx), // giỗ đầu của X
    generation_members: (ctx) => require('./generationMembersHandler').handleGenerationMembers(ctx), // đời thứ N có những ai
    child_order: (ctx) => require('./childOrderHandler').handleChildOrder(ctx), // X là con thứ mấy
    sibling_rank: (ctx) => require('./siblingRankHandler').handleSiblingRank(ctx), // em út / người lớn nhất trong anh chị em
    age_compare: (ctx) => require('./ageCompareHandler').handleAgeCompare(ctx), // ai lớn tuổi hơn, hơn mấy tuổi
    household: (ctx) => require('./householdHandler').handleHousehold(ctx), // nhà X có mấy người, gồm những ai
    age_list: (ctx) => require('./ageListHandler').handleAgeList(ctx), // ai trên 80 tuổi, ai tuổi Thìn, ai lớn tuổi hơn X
    zodiac: (ctx) => require('./zodiacHandler').handleZodiac(ctx), // X tuổi con gì
    birth_element: (ctx) => require('./birthElementHandler').handleBirthElement(ctx), // X mệnh gì, sinh năm N mệnh gì; từ chối bói toán
    element_list: (ctx) => require('./elementListHandler').handleElementList(ctx), // những ai mệnh Kim, ai cùng mệnh với X
    marriage_date: (ctx) => require('./marriageDateHandler').handleMarriageDate(ctx), // X cưới năm nào
    lunar_date: (ctx) => require('./lunarDateHandler').handleLunarDate(ctx), // đổi ngày âm/dương, Tết, ngày sinh âm
    member_list: (ctx) => require('./memberListHandler').handleMemberList(ctx), // quê quán, con nuôi, thọ nhất, độc thân
    hometown_list: (ctx) => require('./hometownHandler').handleHometownList(ctx), // ai cùng quê với X, bao nhiêu người quê Y
    missing_info: (ctx) => require('./missingInfoHandler').handleMissingInfo(ctx), // ai chưa có ngày sinh, ảnh, ngày giỗ; hồ sơ còn thiếu
    missing_parents: (ctx) => require('./profileGapsHandler').handleMissingParents(ctx), // ai chưa ghi cha, mẹ
    person_gaps: (ctx) => require('./profileGapsHandler').handlePersonGaps(ctx), // hồ sơ của tôi / của X còn thiếu gì
    person_extra: (ctx) => require('./personExtraHandler').handlePersonExtra(ctx), // sinh nhật, mất bao lâu, nghề, khác mẹ
    scoped_stats: (ctx) => require('./scopedStatsHandler').handleScopedStats(ctx), // lớn/nhỏ tuổi nhất một đời, một bên; nam/nữ theo đời
    kin_facts: (ctx) => require('./kinFactsHandler').handleKinFacts(ctx), // cách nhau mấy đời, ai vai trên, bên nội hay ngoại
    clan_branch: (ctx) => require('./branchHandler').handleBranch(ctx), // mấy chi, thuộc chi nào, trưởng chi
    kin_group: (ctx) => require('./kinGroupHandler').handleKinGroup(ctx), // mấy cô mấy chú, thông gia, chị em dâu, đích tôn
    out_of_scope: (ctx) => require('./intents/offTopic').handleOffTopic(ctx), // thời tiết, mật khẩu, chuyện riêng tư
    assumed_kin: (ctx) => require('./assumedKinHandler').handleAssumedKin(ctx), // con/vợ/chồng tôi gọi X là gì
};

const hasExtraIntent = (intent) => Object.prototype.hasOwnProperty.call(HANDLERS, intent);

async function handleExtraIntent(intent, ctx) {
    return HANDLERS[intent](ctx);
}

module.exports = { hasExtraIntent, handleExtraIntent };
