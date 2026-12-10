// Kho kiến thức phong tục soạn sẵn (mục C nhóm 1): dòng họ, thờ cúng, cách gọi họ hàng. Cùng định dạng với knowledgeRites.js.
// Đây là kiến thức chung, không nói gì về dữ liệu của một dòng họ cụ thể; câu "X của tôi là ai" vẫn do graph trả lời.
const LINEAGE = [
    {
        id: 'truong_ho',
        title: 'Trưởng họ',
        topics: ['trưởng họ', 'tộc trưởng', 'trưởng tộc', 'trưởng dòng họ', 'người trưởng họ'],
        frames: ['define'],
        answer: 'Trưởng họ (tộc trưởng) là người đứng đầu dòng họ về việc thờ cúng và giữ nề nếp: thường là con trai trưởng nối đời của ngành trưởng, '
            + 'lo hương khói ở nhà thờ họ, giữ gia phả, chủ trì giỗ tổ và các buổi họp họ.',
        note: 'Nhiều họ ngày nay có thêm ban liên lạc hoặc hội đồng gia tộc lo việc chung; cách chọn trưởng họ (theo ngành trưởng, vai vế, tuổi tác hay do họ bầu) khác nhau theo vùng và từng dòng họ.',
    },
    {
        id: 'truong_chi',
        title: 'Trưởng chi',
        topics: ['trưởng chi', 'trưởng ngành', 'trưởng nhánh', 'chi trưởng', 'ngành trưởng'],
        frames: ['define'],
        answer: 'Trưởng chi là người đứng đầu một chi (ngành) trong dòng họ, thường là con trai trưởng nối đời của người lập chi; '
            + 'lo thờ cúng tổ chi, giữ gia phả chi và thay mặt chi trong việc họ.',
        note: '"Chi trưởng" có nơi hiểu là chi cả (chi của con trưởng), khác với "trưởng chi" là người đứng đầu một chi; cách gọi tùy vùng và từng họ.',
    },
    {
        id: 'dich_ton',
        title: 'Đích tôn',
        topics: ['đích tôn', 'cháu đích tôn', 'trưởng tôn', 'cháu trưởng', 'đích tử'],
        frames: ['define'],
        answer: 'Cháu đích tôn là con trai trưởng của con trai trưởng, tức cháu nội trai trưởng của dòng trưởng. '
            + 'Theo lệ cũ, đích tôn là người nối dõi, sau này gánh việc thờ cúng ông bà, tổ tiên.',
        note: 'Nhiều nơi gọi rộng "cháu đích tôn" cho cháu nội trai đầu tiên; quan niệm về vai trò nối dõi đã thay đổi nhiều và khác nhau giữa các gia đình.',
    },
    {
        id: 'con_truong',
        title: 'Con trưởng (trưởng nam)',
        topics: ['con trưởng', 'trưởng nam', 'con cả', 'con trai trưởng', 'con trai cả', 'trưởng nữ'],
        frames: ['define'],
        answer: 'Con trưởng (trưởng nam) là người con trai đầu của cha mẹ. Theo lệ cũ, con trưởng chịu trách nhiệm chính trong việc thờ cúng cha mẹ, '
            + 'làm chủ lễ khi giỗ và giữ phần hương hỏa.',
        note: 'Ngày nay nhiều gia đình để con thứ hoặc con gái thờ cúng tùy hoàn cảnh; lệ này khác nhau theo vùng và gia đình.',
    },
    {
        id: 'thua_tu',
        title: 'Thừa tự',
        topics: ['thừa tự', 'con thừa tự', 'người thừa tự', 'lập tự', 'nối dõi', 'nối dõi tông đường'],
        frames: ['define'],
        answer: 'Thừa tự là nhận việc nối dõi và thờ cúng cho một người hay một nhánh, thường kèm việc giữ phần tài sản dành cho thờ cúng (hương hỏa). '
            + 'Theo lệ cũ, người mất không có con trai có thể lập con nuôi hoặc một người cháu trong họ làm con thừa tự.',
        note: 'Đây là tục lệ, khác nhau theo vùng và dòng họ. Về pháp luật hiện hành, thừa kế không phân biệt con trai, con gái; việc thờ cúng do gia đình thỏa thuận hoặc theo di chúc.',
    },
    {
        id: 'huong_hoa',
        title: 'Hương hỏa',
        topics: ['hương hỏa', 'ruộng hương hỏa', 'đất hương hỏa', 'nhà hương hỏa', 'tài sản hương hỏa', 'của hương hỏa'],
        frames: ['define'],
        answer: 'Hương hỏa (nghĩa đen là "hương và lửa") là phần tài sản như nhà, đất, ruộng dành riêng cho việc thờ cúng tổ tiên, '
            + 'thường giao cho người thừa tự hoặc con trưởng quản lý và không đem chia. '
            + 'Bộ luật Dân sự 2015 có quy định về di sản dùng vào việc thờ cúng (Điều 645).',
        note: 'Cách giữ và dùng phần hương hỏa tùy lệ từng dòng họ, gia đình; việc cụ thể về tài sản nên hỏi người có chuyên môn pháp luật.',
    },
    {
        id: 'tu_duong',
        title: 'Từ đường (nhà thờ họ)',
        topics: ['từ đường', 'nhà thờ họ', 'nhà thờ tộc', 'nhà thờ chi', 'nhà từ đường', 'nhà thờ tổ', 'tộc đường'],
        frames: ['define'],
        answer: 'Từ đường (nhà thờ họ) là nơi thờ tổ tiên chung của cả dòng họ; nhà thờ chi thờ tổ của một chi. '
            + 'Đây là nơi tổ chức giỗ tổ, tế lễ, họp họ và thường do trưởng họ hoặc trưởng chi trông nom hương khói.',
        note: 'Tên gọi (từ đường, nhà thờ họ, nhà thờ tộc) và cách bài trí khác nhau theo vùng và theo từng dòng họ.',
    },
    {
        id: 'gia_pha',
        title: 'Gia phả',
        topics: ['gia phả', 'gia phổ', 'tộc phả', 'phả hệ', 'cuốn gia phả', 'sổ gia phả', 'phả đồ'],
        frames: ['define'],
        answer: 'Gia phả là sổ ghi chép về một dòng họ hay một chi: nguồn gốc, các đời, tên tuổi, ngày sinh, ngày mất (ngày giỗ), nơi đặt mộ, '
            + 'vợ chồng con cái và công trạng của các thành viên. Gia phả của cả họ thường gọi là tộc phả; sơ đồ các đời gọi là phả đồ.',
        note: 'Cách ghi gia phả (có ghi con gái, con dâu hay không; đếm đời từ ai) khác nhau giữa các vùng và các dòng họ.',
    },
    {
        id: 'doi_the_he',
        title: 'Đời và thế hệ',
        topics: ['đời', 'thế hệ', 'đời thứ', 'thế thứ', 'đời trong gia phả', 'thế hệ trong gia phả', 'thủy tổ', 'tiên tổ'],
        frames: ['define'],
        answer: 'Trong gia phả, mỗi đời (thế hệ) là một bậc cha – con. Thường đời thứ nhất là thủy tổ (người lập họ hoặc người đầu tiên đến lập nghiệp), '
            + 'con của thủy tổ là đời thứ hai, cháu là đời thứ ba... Những người cùng đời là cùng vai vế, dù tuổi có thể chênh nhau nhiều.',
        note: 'Mỗi dòng họ có thể đếm đời từ một cụ tổ khác nhau (thủy tổ, tổ chi), nên "đời thứ mấy" chỉ so được trong cùng một cuốn gia phả; cách đếm và ghi đời cũng khác nhau theo vùng.',
    },
];

const CALL_TERMS = [
    {
        id: 'coc_cheo',
        title: 'Anh em cọc chèo',
        topics: ['anh em cọc chèo', 'cọc chèo', 'anh em đồng hao', 'đồng hao', 'anh em bạn rể', 'bạn rể', 'anh em rể'],
        frames: ['define'],
        answer: 'Anh em cọc chèo (anh em đồng hao, anh em bạn rể) là những người đàn ông cùng lấy các chị em gái ruột trong một nhà. '
            + 'Vai anh, em tính theo vợ: lấy chị là anh, lấy em là em, không theo tuổi.',
        note: 'Tên gọi khác nhau theo vùng: miền Bắc hay nói "anh em cọc chèo", nhiều nơi khác gọi "anh em đồng hao" hoặc "anh em bạn rể".',
    },
    {
        id: 'chi_em_dau',
        title: 'Chị em dâu',
        topics: ['chị em dâu', 'chị dâu em dâu', 'chị dâu', 'em dâu', 'chị em bạn dâu', 'bạn dâu'],
        frames: ['define'],
        answer: 'Chị em dâu (chị em bạn dâu) là những người phụ nữ cùng làm dâu một nhà, tức vợ của các anh em trai ruột. '
            + 'Vai gọi theo chồng: vợ của anh là chị dâu, vợ của em là em dâu, không theo tuổi.',
        note: 'Cách xưng hô giữa chị em dâu và với gia đình chồng khác nhau theo vùng và nếp nhà.',
    },
    {
        id: 'thong_gia',
        title: 'Ông bà thông gia',
        topics: ['ông bà thông gia', 'thông gia', 'sui gia', 'ông bà sui', 'bên thông gia', 'nhà thông gia', 'ông sui', 'bà sui'],
        frames: ['define'],
        answer: 'Thông gia là quan hệ giữa cha mẹ hai bên khi con cái lấy nhau: cha mẹ bên chồng và cha mẹ bên vợ gọi nhau là ông bà thông gia. '
            + 'Miền Nam thường gọi là sui gia (ông sui, bà sui).',
        note: 'Cách xưng hô giữa hai bên thông gia (anh chị, ông bà, theo tuổi hay theo vai) tùy vùng và tùy gia đình.',
    },
    {
        id: 'noi_ngoai',
        title: 'Bên nội và bên ngoại',
        topics: ['bên nội', 'bên ngoại', 'họ nội', 'họ ngoại', 'nhà nội', 'nhà ngoại', 'nội ngoại', 'bên nội bên ngoại', 'nội', 'ngoại'],
        frames: ['define'],
        answer: 'Bên nội là họ hàng phía cha (ông bà nội là cha mẹ của cha), bên ngoại là họ hàng phía mẹ (ông bà ngoại là cha mẹ của mẹ). '
            + 'Gia phả theo phụ hệ thường ghi chủ yếu bên nội.',
        note: 'Một số dân tộc và địa phương theo mẫu hệ hoặc coi trọng hai bên như nhau; cách gọi và nếp qua lại hai bên khác nhau theo vùng.',
    },
    {
        id: 'co_di_chu_bac',
        title: 'Cô, dì, chú, bác, cậu, mợ, thím, dượng',
        topics: ['cô', 'dì', 'chú', 'bác', 'cậu', 'mợ', 'thím', 'dượng', 'cô dì chú bác', 'cô dì chú bác cậu mợ', 'cô dì chú bác cậu mợ thím dượng'],
        frames: ['define'],
        answer: 'Cách gọi phổ biến:\n'
            + '- Bên cha: anh của cha là bác; em trai của cha là chú, vợ chú là thím; em gái của cha là cô.\n'
            + '- Bên mẹ: anh, em trai của mẹ thường gọi là cậu, vợ cậu là mợ; em gái của mẹ là dì.\n'
            + '- Chồng của cô, dì: miền Bắc thường gọi là chú, miền Nam gọi là dượng.',
        note: 'Cách gọi khác nhau theo vùng: miền Bắc gọi cả anh, chị của cha mẹ là bác (bác trai, bác gái); '
            + 'miền Nam gọi chị và em gái của cha đều là cô, chị và em gái của mẹ đều là dì. Mỗi gia đình còn có thể có cách gọi riêng.',
    },
    {
        id: 'dau_re',
        title: 'Con dâu và con rể',
        topics: ['con dâu', 'con rể', 'dâu', 'rể', 'nàng dâu', 'chàng rể', 'dâu rể', 'con dâu con rể'],
        frames: ['define'],
        answer: 'Con dâu là vợ của con trai; con rể là chồng của con gái. Con dâu gọi cha mẹ chồng là bố mẹ (ba má), con rể gọi cha mẹ vợ là bố mẹ.',
        note: 'Nếp làm dâu, làm rể và cách xưng hô (thầy u, ba má, cha mẹ...) khác nhau theo vùng và gia đình.',
    },
    {
        id: 'chau_noi_ngoai',
        title: 'Cháu nội và cháu ngoại',
        topics: ['cháu nội', 'cháu ngoại', 'cháu ruột', 'cháu họ', 'cháu', 'cháu nội ngoại', 'cháu nội cháu ngoại'],
        frames: ['define'],
        answer: 'Cháu nội là con của con trai; cháu ngoại là con của con gái. Con của anh chị em ruột mình cũng gọi là cháu (cháu ruột), '
            + 'còn con của anh chị em họ là cháu họ.',
        note: 'Gia phả theo phụ hệ thường ghi cháu nội vào họ, cháu ngoại thuộc họ bên kia; cách ghi và cách gọi tùy dòng họ, tùy vùng.',
    },
    {
        id: 'chat_chut_chit',
        title: 'Chắt, chút, chít',
        topics: ['chắt', 'chút', 'chít', 'chắt chút chít', 'cháu chắt', 'chắt chút', 'con cháu chắt chút chít', 'chắt nội', 'chắt ngoại'],
        frames: ['define'],
        answer: 'Tính từ mình trở xuống: con, cháu (con của con), chắt (con của cháu), chút (con của chắt), chít (con của chút). '
            + 'Như vậy chắt cách mình ba đời, chút bốn đời, chít năm đời.',
        note: 'Hai chữ "chút", "chít" ít dùng trong đời thường và có nơi gọi khác; nhiều gia đình gọi chung là "cháu chắt".',
    },
    {
        id: 'cu_ky',
        title: 'Cụ, kỵ (ông cố, ông sơ)',
        topics: ['cụ', 'kỵ', 'cụ kỵ', 'ông cố', 'bà cố', 'ông sơ', 'bà sơ', 'cố', 'sơ', 'cụ nội', 'cụ ngoại', 'ông bà cụ kỵ', 'ông bà tổ tiên'],
        frames: ['define'],
        answer: 'Tính từ mình trở lên: cha mẹ, ông bà (cha mẹ của cha mẹ), cụ (cha mẹ của ông bà), kỵ (cha mẹ của cụ). '
            + 'Miền Nam thường gọi cụ là ông cố, bà cố và kỵ là ông sơ, bà sơ.',
        note: 'Cách gọi các bậc trên ông bà khác nhau theo vùng (cụ, cố, kỵ, sơ...) và có nơi dùng lẫn; nên đối chiếu với cách gọi trong họ.',
    },
    {
        id: 'anh_em_ho',
        title: 'Anh em họ',
        topics: ['anh em họ', 'chị em họ', 'anh chị em họ', 'anh em con chú con bác', 'con chú con bác', 'anh em con cô con cậu', 'con cô con cậu', 'con dì con già', 'anh em bà con'],
        frames: ['define'],
        answer: 'Anh em họ là con của các anh chị em ruột của cha hoặc mẹ (con chú con bác, con cô con cậu, con dì...). '
            + 'Vai anh, em tính theo vai của cha mẹ chứ không theo tuổi: con của bác là anh, chị dù ít tuổi hơn mình.',
        note: 'Cách gọi anh em họ (anh em con chú con bác, con cô con cậu, con dì con già) khác nhau theo vùng; có gia đình xưng theo tuổi cho dễ.',
    },
    {
        id: 'ket_hon_ho_hang',
        title: 'Họ hàng mấy đời thì được lấy nhau',
        topics: ['phạm vi ba đời', 'trong phạm vi ba đời', 'ba đời', 'kết hôn cận huyết', 'hôn nhân cận huyết', 'cận huyết'],
        frames: ['define'],
        questions: [
            '^(?:họ hàng|anh em họ|chị em họ|người trong họ|người cùng họ|bà con|anh em|họ) (?:cách )?(?:mấy|bao nhiêu) đời (?:thì |mới )?(?:được|có thể|cho) (?:phép )?(?:lấy nhau|kết hôn|cưới nhau)$',
            '^(?:họ hàng|anh em họ|chị em họ|người cùng họ|bà con|anh em con chú con bác|anh em con cô con cậu|con chú con bác|con cô con cậu|con dì) (?:có )?(?:được|có thể|được phép) (?:lấy nhau|kết hôn|cưới nhau)(?: không)?$',
            '^(?:pháp )?luật (?:(?:quy định|cấm) )?(?:(?:họ hàng|anh em họ|người cùng họ) )?(?:mấy|bao nhiêu) đời (?:thì |mới )?(?:không )?(?:được|cấm) (?:lấy nhau|kết hôn)$',
            '^(?:cấm|không được) kết hôn (?:trong phạm vi )?(?:mấy|bao nhiêu|ba) đời(?: (?:là gì|là sao|là như thế nào|là thế nào|gồm những ai))?$',
            '^(?:trong )?phạm vi ba đời gồm (?:những )?ai$',
        ],
        answer: 'Theo Luật Hôn nhân và gia đình 2014 của Việt Nam (Điều 5), cấm kết hôn giữa những người cùng dòng máu về trực hệ '
            + 'và giữa những người có họ trong phạm vi ba đời. Theo Điều 3 của luật này, phạm vi ba đời tính từ một gốc: cha mẹ là đời thứ nhất; '
            + 'anh chị em cùng cha mẹ, cùng cha khác mẹ, cùng mẹ khác cha là đời thứ hai; anh chị em con chú, con bác, con cô, con cậu, con dì là đời thứ ba. '
            + 'Như vậy anh chị em họ gần (con chú con bác, con cô con cậu, con dì) không được lấy nhau; từ đời thứ tư trở đi luật không cấm. '
            + 'Luật cũng cấm kết hôn giữa người đã từng là cha mẹ nuôi với con nuôi, giữa cha chồng với con dâu, mẹ vợ với con rể, cha dượng với con riêng của vợ, mẹ kế với con riêng của chồng.',
        note: 'Đây là quy định của pháp luật Việt Nam (nên đối chiếu văn bản hiện hành khi cần). Nhiều dòng họ còn giữ lệ riêng kiêng lấy người cùng họ dù cách xa hơn ba đời; đó là phong tục, khác nhau theo vùng và từng họ.',
    },
];

module.exports = { LINEAGE, CALL_TERMS };
