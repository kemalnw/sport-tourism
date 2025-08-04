const User = require('../../models').users;
const Participant = require('../../models').participants;
const Province = require('../../models').provinces;
const Regency = require('../../models').regencies;
const compareHash = require('../../helpers/comparePassword');
const { errorResponse } = require('../../helpers/response');
const { pagination, paginationResponse } = require('../../helpers/pagination');
const { sort, search } = require('../../helpers/filter');
const { sendEmail } = require('../../helpers/sendEmail');
const Op = require('sequelize').Op;
const Sentry = require('@sentry/node');
const ROLE_CONSTANT = require('../../constants/roleConstant');
const jwt = require('jsonwebtoken');
const serviceCrud = require('../services/crud');
const { uploadFile, randomName, getValidExtension } = require('../../helpers/upload');
const bcrypt = require('bcrypt');
const sequelize = require('../../models/index').sequelize;

exports.signUp = async (req, res) => {
    try {
        const emailExist = await serviceCrud.findOne(User, {
            where: { email: req.body.email }
        })

        if (emailExist) {
            return res.status(401).json({ message: 'Email sudah terdaftar.' });
        }

        let path_photo = req.body.path_photo;

        if (req.file) {
            const extension = await getValidExtension(req);
            const filename = await randomName(16);
            const source = req.file.path;
            const destination = `users/${filename}.${extension}`;
            path_photo = destination;

            await uploadFile(source, destination);
        }

        let { role_id, name, email, phone, password } = req.body;
        const { birth_date, gender, nationality, province_id, regency_id, address } = req.body;
        const { profession, school_major, event_reason, event_referrer, agreement } = req.body;
        const { organization_id, company_id } = req.body;

        const salt = bcrypt.genSaltSync(10);

        if (password) {
            var randomString = password;
            password = bcrypt.hashSync(password, salt);
        }
        else {
            var randomString = Math.random().toString(36).slice(-8);
            password = bcrypt.hashSync(randomString, salt);
        }

        if (!role_id) role_id = ROLE_CONSTANT.MEMBER;

        const user = await serviceCrud.create(User, {
            role_id, name, email, phone, password, province_id, regency_id,
            birth_date, gender, nationality, address, path_photo,
            profession, school_major, event_reason, event_referrer, agreement,
            organization_id, company_id
        });

        // SEND EMAIL
        const paramEmail = {
            from: '"DigitalOne Pamerun" <pamerun@digitalone.co.id>',
            to: email,
            subject: "Account Registration",
            template: "success-signup",
            context: {
                name: name,
                password: randomString
            },
            defaultLayout: "success-signup.ejs"
        };

        await sendEmail(paramEmail);

        res.json(user);
    }
    catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.signIn = async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await serviceCrud.findOne(User, {
            where: { email }
        });

        if (user) {
            if (compareHash(password, user.password)) {
                if (!req.allowedRoles.includes(user.role_id)) {
                    return res.status(401)
                        .json({ message: `you not authorized` })
                }

                const payload = {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    role_id: user.role_id
                }
                const token = jwt.sign(payload, process.env.JWT_SECRET_KEY);
                const cloneUser = JSON.parse(JSON.stringify(user))
                delete cloneUser.password;
                return res.json({ user: cloneUser, token })
            }
        }

        res.status(401)
            .json({ message: `email / password salah !` });
    }
    catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.me = async (req, res) => {
    try {
        const user = await User.findByPk(req.loggedInUser.id, {
            attributes: {
                exclude: ['password']
            },
            include: ['province', 'regency', 'organization', 'company']
        });

        // const query = {
        //     user_id: user.id
        // }

        // const distance = await serviceCrud.findAll(Participant, {
        //     attributes: [[sequelize.fn('sum', sequelize.col('distance')), 'total']],
        //     where: query
        // });
        // const distanceKilometer = distance[0].dataValues.total / 1000;
        // const totalDistance = distanceKilometer.toFixed(2);

        // const participants = await serviceCrud.findAll(Participant, {
        //     attributes: ['duration'],
        //     where: query
        // });

        // let totalMinute = 0, totalSecond = 0;
        // for (participant of participants) {
        //     const duration = participant.duration.split(':');
        //     const minutes = parseInt(duration[0]);
        //     const seconds = parseInt(duration[1]);
        //     totalMinute += minutes;
        //     totalSecond += seconds;
        //     if (totalSecond > 60) {
        //         totalMinute += 1;
        //         totalSecond -= 60;
        //     }
        // }
        // const totalDuration = totalMinute + ':' + totalSecond;

        // user.setDataValue('total_duration', totalDuration);
        // user.setDataValue('total_distance', totalDistance);

        res.json(user);
    } catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.getAll = async (req, res) => {
    try {
        const params = {
            size: req.query.size || 10,
            page: req.query.page || 1,
            sort: await sort(req.query.sort)
        };
        const by_role = req.query.by_role ? +req.query.by_role : null;
        const by_organization = req.query.by_organization ? +req.query.by_organization : null;
        const by_company = req.query.by_company ? +req.query.by_company : null;
        const by_province_id = req.query.by_province_id ? +req.query.by_province_id : null;
        const by_regency_id = req.query.by_regency_id ? +req.query.by_regency_id : null;
        const keyword = req.query.keyword ? req.query.keyword : '';
        const query = {
            where: {
                [Op.or]: [
                    { name: { [Op.like]: `%${keyword}%` } },
                    { phone: { [Op.like]: `%${keyword}%` } },
                    { email: { [Op.like]: `%${keyword}%` } },
                    { gender: { [Op.like]: `%${keyword}%` } },
                    { nationality: { [Op.like]: `%${keyword}%` } },
                    { address: { [Op.like]: `%${keyword}%` } },
                ]
            },
            include: [
                {
                    model: Province,
                },
                {
                    model: Regency,
                }
            ]
        }
        if (by_organization) {
            query.where.organization_id = by_organization;
        }
        else if (by_company) {
            query.where.company_id = by_company;
        }

        if (by_role) {
            query.where.role_id = by_role;
        }
        if (by_province_id) {
            query.where.province_id = by_province_id;
        }
        if (by_regency_id) {
            query.where.regency_id = by_regency_id;
        }
        const count = await serviceCrud.count(User, query);

        const paginate = await pagination(params.size, params.page, count, `/users?`);
        query.limit = paginate.size;
        query.offset = paginate.skip;
        query.order = params.sort;
        query.attributes = {
            exclude: ['password']
        }

        const rows = await serviceCrud.findAll(User, query);
        const data = await paginationResponse(count, paginate, rows);

        res.json(data);
    }
    catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.get = async (req, res) => {
    try {
        const user = await User.findByPk(req.params.id, {
            attributes: {
                exclude: ['password']
            }
        });
        res.json(user);
    } catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.update = async (req, res) => {
    try {
        const user = req.loggedInUser;
        let idUser = req.params.id || null;
        if (!idUser) {
            idUser = user.id
        }
        const { role_id, name, email, phone, password } = req.body;
        const { birth_date, gender, nationality, province_id, regency_id, address } = req.body;
        const { profession, school_major, path_photo } = req.body;

        await User.update({
            role_id, name, email, phone, password,
            birth_date, gender, nationality, province_id, regency_id, address,
            profession, school_major, path_photo,
        }, {
            where: {
                id: idUser
            }
        });

        let userUpdated = await serviceCrud.findOne(User, {
            where: {
                id: idUser
            }
        });
        userUpdated = userUpdated.toJSON();
        delete userUpdated.password;

        res.json(userUpdated);
    }
    catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.changePassword = async (req, res) => {
    try {
        const { current_password, new_password, confirm_password } = req.body;
        const user = await serviceCrud.findOne(User, {
            where: { id: req.loggedInUser.id }
        });

        if (compareHash(current_password, user.password)) {
            if (new_password !== confirm_password) {
                return res.status(422).json({ message: 'Konfirmasi kata sandi tidak sesuai.' });
            }

            const salt = bcrypt.genSaltSync(10);
            const password = bcrypt.hashSync(new_password, salt);

            await serviceCrud.update(User, {
                password
            }, {
                where: {
                    id: user.id
                }
            });
        }
        else {
            return res.status(422).json({ message: 'Kata sandi terakhir tidak sesuai.' });
        }

        res.json({ message: 'Kata sandi berhasil diubah.' });
    }
    catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}


exports.forgetPassword = async (req, res) => {
    try {
        const { email } = req.body
        const user = await User.findOne({
            where: { email }
        })

        if (user) {
            const salt = bcrypt.genSaltSync(10);
            const randomString = Math.random().toString(36).slice(-8);
            const password = bcrypt.hashSync(randomString, salt);

            const response =
                await User.update({ password }, {
                    where: { id: user.id }
                });

            if (response[0]) {
                // SEND EMAIL
                const paramEmail = {
                    from: '"DigitalOne Pamerun" <pamerun@digitalone.co.id>',
                    to: email,
                    subject: "Forget Password",
                    template: "forget-password",
                    context: {
                        name: user.name,
                        email,
                        password: randomString
                    },
                    defaultLayout: "forget-password.ejs"
                };

                await sendEmail(paramEmail);

                return res.json({ message: 'Silahkan cek email Anda' });
            }
            return res.status(422).json({ message: 'Akun tidak ditemukan' });
        }
        res.status(422).json({ message: 'Akun tidak ditemukan' });
    }
    catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.delete = async (req, res) => {
    try {
        const id = req.params.id;

        await serviceCrud.delete(User, {
            where: {
                id: id
            }
        })
        res.json({ message: 'Success.' });
    }
    catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.registerTokenFcm = async (req, res) => {
    try {
        const user = req.loggedInUser;
        const { token } = req.body;
        if (!token) {
            return res.status(403).json({
                message: 'token is required',
            });
        }

        await serviceCrud.update(User,
            {
                token_fcm: token
            },
            {
                where: { id: user.id }
            })

        res.json({ message: 'Success.' });
    } catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}