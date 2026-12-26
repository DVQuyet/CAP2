// Schema người và gia đình trên cây gia phả, bỏ qua cặp nghi trùng.
const { validate, v } = require('../validate');
const { EMAIL_MAX, name, nullableId } = require('./fields');

// ---- Gia phả ----
const personFields = {
    display_name: name('họ tên', 150),
    surname: name('họ'),
    middle_name: name('tên đệm'),
    first_name: name('tên'),
    hometown: name('quê quán', 255),
    address: name('địa chỉ', 255),
    phone: name('số điện thoại', 30),
    email: name('email', EMAIL_MAX),
    bio: v.string({ max: 5000, label: 'tiểu sử' }),
    note: v.string({ max: 5000, label: 'ghi chú' }),
    birth_date: v.string({ max: 32, label: 'ngày sinh' }),
    death_date: v.string({ max: 32, label: 'ngày mất' }),
};

const parentFields = {
    parent_father_id: nullableId('id cha'),
    parent_mother_id: nullableId('id mẹ'),
    father_person_id: nullableId('id cha'),
    mother_person_id: nullableId('id mẹ'),
};

const createPerson = validate({ body: { ...personFields, ...parentFields } });
const updatePerson = validate({
    params: { id: v.id({ label: 'id thành viên' }) },
    body: personFields,
});
const linkRelations = validate({
    body: { person_id: v.id({ label: 'person_id', message: 'person_id không hợp lệ' }), ...parentFields },
});
const createFamily = validate({
    body: {
        father_id: nullableId('id cha'),
        mother_id: nullableId('id mẹ'),
        father_person_id: nullableId('id cha'),
        mother_person_id: nullableId('id mẹ'),
    },
});
const updateFamily = validate({
    params: { familyId: v.id({ label: 'family_id', message: 'family_id khong hop le' }) },
    body: {
        father_id: nullableId('id cha'),
        mother_id: nullableId('id mẹ'),
        father_person_id: nullableId('id cha'),
        mother_person_id: nullableId('id mẹ'),
    },
});
const addFamilyChild = validate({
    params: { familyId: v.id({ label: 'family_id', message: 'family_id hoac person_id khong hop le' }) },
    body: { person_id: nullableId('person_id'), child_id: nullableId('child_id') },
});

const dismissDuplicate = validate({
    body: {
        person_a_id: v.id({ required: true, label: 'người thứ nhất' }),
        person_b_id: v.id({ required: true, label: 'người thứ hai' }),
    },
});

module.exports = {
    createPerson, updatePerson, linkRelations, createFamily, updateFamily, addFamilyChild, dismissDuplicate,
};
