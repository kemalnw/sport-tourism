const Participant = require('../../models').participants;
const ParticipantRoute = require('../../models').participant_routes;
const User = require('../../models').users;
const Province = require('../../models').provinces;
const Regency = require('../../models').regencies;
const Event = require('../../models').events;
const EventGroup = require('../../models').event_groups;
const { errorResponse } = require('../../helpers/response');
const { sort } = require('../../helpers/filter');
const { pagination, paginationResponse } = require('../../helpers/pagination');
const Sentry = require('@sentry/node');
const serviceCrud = require('../services/crud');
const sequelize = require('../../models/index').sequelize;
const Op = require('sequelize').Op;

exports.getAll = async (req, res) => {
    try {
        const params = {
            size: req.query.size || 10,
            page: req.query.page || 1,
            sort: await sort(req.query.sort),
            search: req.query.search ? JSON.parse(req.query.search) : null,
            keyword: req.query.keyword,
            sortByRanking: req.query.sort_by_ranking || false
        };
        const by_cheat = req.query.by_cheat;
        const by_complaint = req.query.by_complaint;
        const by_event = req.query.by_event ? +req.query.by_event : null;
        const by_event_group = req.query.by_event_group ? +req.query.by_event_group : null;

        const query = {
            where: {
                [Op.or]: [
                    { distance: { [Op.like]: `%${params.keyword}%` } },
                    { duration: { [Op.like]: `%${params.keyword}%` } },
                    { '$user.name$': { [Op.like]: `%${params.keyword}%` } },
                    { '$user.email$': { [Op.like]: `%${params.keyword}%` } },
                ]
            },
            include: [
                {
                    model: User,
                    attributes: ['id', 'name', 'email', 'path_photo', 'gender'],
                    required: true,
                    include: [Province, Regency]
                },
                {
                    model: Event,
                    attributes: ['id', 'name', 'description', 'photo'],
                    required: true
                },
                {
                    model: EventGroup,
                    attributes: ['id', 'name', 'description'],
                    required: true
                },
            ]
        }
        if (by_event) {
            query.where.event_id = by_event;
        } else if (by_event_group) {
            query.where.event_group_id = by_event_group;
        }

        if (params.sortByRanking) {
            params.sort.unshift(sequelize.fn('isnull', sequelize.col('ranking')));
        }

        if (by_cheat) {
            query.where.is_cheat = by_cheat;
        }
        if (by_complaint) {
            query.where.is_complaint = by_complaint;
        }
        const count = await serviceCrud.count(Participant, query);

        const paginate = await pagination(params.size, params.page, count, `/participants?`);
        query.limit = paginate.size;
        query.offset = paginate.skip;
        query.order = params.sort;

        if (by_event) {
            query.where.event_id = by_event;
        } else if (by_event_group) {
            query.where.event_group_id = by_event_group;
        }

        const rows = await serviceCrud.findAll(Participant, query);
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
        const id = req.params.id;
        const data = await serviceCrud.findOne(Participant, {
            where: {
                id: id
            },
            include: [
                {
                    model: User,
                    attributes: {
                        exclude: ['password']
                    },
                    required: true
                },
                {
                    model: Event,
                    required: true
                },
                {
                    model: EventGroup,
                    required: true
                },
            ]
        });

        res.json(data);
    }
    catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.create = async (req, res) => {
    try {
        const { participant_no, payment_status, distance, duration, path_proof_of_payment, user_id, event_id, event_group_id } = req.body;

        const data = await serviceCrud.create(Participant, {
            participant_no, payment_status, distance, duration, path_proof_of_payment, user_id, event_id, event_group_id
        });

        res.json(data);
    }
    catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.update = async (req, res) => {
    try {
        const id = req.params.id;
        const { participant_no, payment_status, distance, duration, path_proof_of_payment, user_id, event_id, event_group_id } = req.body;

        await serviceCrud.update(Participant, {
            participant_no, payment_status, distance, duration, path_proof_of_payment, user_id, event_id, event_group_id
        }, {
            where: {
                id: id
            }
        });

        res.json({ message: 'Success.' });
    }
    catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.updateIsCheat = async (req, res) => {
    try {
        const id = req.params.id;
        const { is_cheat } = req.body;

        await serviceCrud.update(Participant, { is_cheat }, {
            where: {
                id: id
            }
        });

        res.json({ message: 'Success.' });
    }
    catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.delete = async (req, res) => {
    try {
        const id = req.params.id;

        await serviceCrud.delete(Participant, {
            where: {
                id: id
            }
        })
        // 
        // where model have field event_id = null
        // 

        res.json({ message: 'Success.' });
    }
    catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.criteria = async (req, res) => {
    try {
        const criteria = {
            is_cheat: 0,
            is_finish: 1,
            duration: 12 * 60, // Duration Virtual (detik)
            avg_accuracy: 100,
            distance: 4750
        }

        const event_id = req.query.event_id;
        const totalParticipants = await serviceCrud.count(Participant, {
            where: { event_id }
        })
        const totalParticipantsFinish = await serviceCrud.count(Participant, {
            where: { event_id, is_finish: 1 }
        })
        const totalParticipantsFinishUncheat = await serviceCrud.count(Participant, {
            where: { event_id, is_finish: 1, is_cheat: 0 }
        })
        const totalParticipantsFinishCheat = totalParticipantsFinish - totalParticipantsFinishUncheat;

        let participants = await serviceCrud.findAll(Participant, {
            where: {
                event_id,
                is_finish: criteria.is_finish,
                is_cheat: criteria.is_cheat,
                distance: {
                    [Op.gte]: criteria.distance
                }
            },
            // include: [
            //     {
            //         model: ParticipantRoute,
            //         attributes: [[sequelize.fn('AVG', sequelize.col('accuracy')), 'average_accuracy']],
            //         required: true,
            //         where: {
            //             accuracy: {
            //                 [Op.gt]: 0
            //             }
            //             // average_accuracy: {
            //             //     [Op.lte]: criteria.avg_accuracy
            //             // }
            //         }
            //     }
            // ],
        })

        participants = participants.filter(el => {
            return el.duration_virtual >= criteria.duration;
        })

        let participantsWithAccuracy = [];
        for (let i = 0; i < participants.length; i++) {
            let averageAccuracy = await serviceCrud.findAll(ParticipantRoute, {
                attributes: [[sequelize.fn('AVG', sequelize.col('accuracy')), 'average_accuracy']],
                where: { participant_id: participants[i].id }
            });

            let avg = JSON.parse(JSON.stringify(averageAccuracy[0]));
            if (avg.average_accuracy <= criteria.avg_accuracy) {
                let data = JSON.parse(JSON.stringify(participants[i]));
                data.averageAccuracy = avg.average_accuracy;
                participantsWithAccuracy.push(data);
            }
        }

        return res.json({
            "criteris": criteria,
            "total_peserta_event": totalParticipants,
            "total_peserta_event_finish": totalParticipantsFinish,
            "total_peserta_event_finish_cheat": totalParticipantsFinishCheat,
            "total_peserta_event_finish_uncheat": totalParticipantsFinishUncheat,
            data: [
                {
                    1: `duration >= ${Math.floor(criteria.duration / 60)} menit ${Math.floor(criteria.duration % 60)} detik  | distance >= ${criteria.distance} meter | akurasi <= ${criteria.avg_accuracy}`,
                    count: participantsWithAccuracy.length
                },
                {
                    2: `duration >= ${Math.floor(criteria.duration / 60)} menit ${Math.floor(criteria.duration % 60)} detik  | distance >= ${criteria.distance} meter`,
                    count: participants.length
                }
            ]
        });
    } catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.route = async (req, res) => {
    try {
        const { participant_id } = req.query || null;
        if (!participant_id) {
            res.status(422).json({ message: 'Parameter participant_id required.' });
        }

        const averageSpeed = await serviceCrud.findAll(ParticipantRoute, {
            attributes: [[sequelize.fn('AVG', sequelize.col('speed')), 'average_speed']],
            where: { participant_id }
        });
        const listSpeed = await serviceCrud.findAll(ParticipantRoute, {
            attributes: ['accuracy', 'speed', 'location'],
            where: { participant_id },
        });

        const payload = {
            average: averageSpeed[0].dataValues.average_speed ? parseFloat(averageSpeed[0].dataValues.average_speed.toFixed(2)) : 0,
            list: listSpeed
        }

        res.json(payload);
    }
    catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.reschedule = async (req, res) => {
    try {
        const id = req.params.id;
        const { event_group_id } = req.body

        await serviceCrud.delete(ParticipantRoute, {
            where: {
                participant_id: id
            }
        })

        await serviceCrud.update(Participant, {
            ranking: null,
            distance: 0,
            duration: 0,
            is_finish: 0,
            finish_at: null,
            is_cheat: 0,
            cheat_counter: 0,
            event_group_id
        }, {
            where: {
                id
            }
        });

        res.json({ message: 'Success.' });
    } catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}