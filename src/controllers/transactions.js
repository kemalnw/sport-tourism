const { errorResponse, successResponse } = require('../../helpers/response');
const { sort } = require('../../helpers/filter');
const { pagination, paginationResponse } = require('../../helpers/pagination');
const Sentry = require('@sentry/node');
const serviceCrud = require('../services/crud');
const generateInvoice = require('../../helpers/invoice').generate;
const Invoice = require('../../models').invoices;
const InvoiceItem = require('../../models').invoice_items;
const Cart = require('../../models').carts;
const User = require('../../models').users;
const Province = require('../../models').provinces;
const Regency = require('../../models').regencies;
const Sponsor = require('../../models').sponsors;
const Company = require('../../models').company;
const SponsorItem = require('../../models').sponsor_items;
const sequelize = require('sequelize');
const Axios = require('axios');
const qs = require('querystring');
const Op = require('sequelize').Op;
const ROLE_CONSTANT = require('../../constants/roleConstant');
const INVOICE_PAYMENT_FOR = require('../../constants/invoicePaymentForConstant');

exports.getAll = async (req, res) => {
    try {
        const user = req.loggedInUser;
        const params = {
            size: req.query.size || 10,
            page: req.query.page || 1,
            sort: await sort(req.query.sort),
            // search: req.query.search ? JSON.parse(req.query.search) : null,
            keyword: req.query.keyword ? req.query.keyword : ''
        };
        const by_company = req.query.by_company ? +req.query.by_company : null;
        const by_payment_for = req.query.by_payment_for || null;
        let query = {
            attributes: {
                exclude: ['req_doku_receive', 'res_doku_notify', 'res_doku_redirect']
            },
            where: {
                [Op.or]: [
                    { invoice_no: { [Op.like]: `%${params.keyword}%` } },
                    { delivery_name: { [Op.like]: `%${params.keyword}%` } },
                    { delivery_address: { [Op.like]: `%${params.keyword}%` } },
                    { status: { [Op.like]: `%${params.keyword}%` } },
                ],
            },
        }

        if (by_company) {
            query.where.company_id = by_company;
        }
        if (by_payment_for !== null) {
            query.where.payment_for = by_payment_for;
        }

        // jika yang request user biasa tampilkan berdasar id user
        if (user.role_id === ROLE_CONSTANT.MEMBER) {
            query.where.user_id = user.id
        }

        const count = await serviceCrud.count(Invoice, query);
        const paginate = await pagination(params.size, params.page, count, `/transactions?`);

        query.include = [
            {
                model: InvoiceItem,
                attributes: ['id', 'name', 'price', 'qty', 'sponsor_id'],
                include: [
                    {
                        model: Sponsor,
                    }
                ]
            },
        ]
        query.limit = paginate.size;
        query.offset = paginate.skip;
        query.order = params.sort;

        const rows = await serviceCrud.findAll(Invoice, query);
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
        const invoice = await serviceCrud.findOne(Invoice, {
            where: { id },
        });

        const data = await serviceCrud.findOne(Invoice, {
            where: { id },
            include: [
                {
                    model: Company,
                    required: invoice.payment_for === INVOICE_PAYMENT_FOR.GOOD ? true : false,
                },
                {
                    model: User,
                    attributes: ['id', 'name', 'email', 'phone', 'path_photo', 'gender'],
                    required: true,
                    include: [Province, Regency]
                },
                {
                    model: InvoiceItem,
                    required: invoice.payment_for === INVOICE_PAYMENT_FOR.GOOD ? true : false,
                    include: [SponsorItem]
                },
            ],
        });

        res.json(data);
    }
    catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.checkout = async (req, res) => {
    try {
        const user = req.loggedInUser;
        const date = new Date();

        const invoices = [];
        for (const payloadRequest of req.body) {
            const sponsor = await serviceCrud.findOne(Sponsor, {
                where: {
                    id: payloadRequest.sponsor_id
                },
                include: [
                    {
                        model: Cart,
                        where: {
                            user_id: user.id
                        },
                        required: true
                    },
                ]
            });
            let total = await serviceCrud.findAll(Cart, {
                attributes: [[sequelize.literal('SUM(price * qty)'), 'result_price']],
                where: {
                    user_id: user.id,
                    sponsor_id: sponsor.id
                }
            });
            total = parseInt(total[0].dataValues.result_price);

            const invoiceCode = await generateInvoice(date);
            const payloadInvoice = {
                invoice_no: invoiceCode,
                delivery_name: payloadRequest.delivery_name,
                delivery_phone: payloadRequest.delivery_phone,
                delivery_address: payloadRequest.delivery_address,
                delivery_fee: payloadRequest.delivery_fee,
                sub_total: total,
                total_price: total + payloadRequest.delivery_fee,
                status: 0,
                courier: payloadRequest.courier,
                user_id: user.id,
                company_id: sponsor.company_id
            };
            let invoice = await serviceCrud.create(Invoice, payloadInvoice);
            invoices.push(invoice);

            const payloadInvoiceItem = []
            for (const cart of sponsor.carts) {
                const invoiceItem = {
                    name: cart.name,
                    price: cart.price,
                    qty: cart.qty,
                    invoice_id: invoice.id,
                    sponsor_id: cart.sponsor_id,
                    sponsor_item_id: cart.sponsor_item_id
                }
                payloadInvoiceItem.push(invoiceItem);
            }
            await serviceCrud.bulkCreate(InvoiceItem, payloadInvoiceItem);

            await serviceCrud.delete(Cart, {
                where: {
                    user_id: user.id,
                    sponsor_id: sponsor.id
                }
            });
        }

        return res.json(successResponse('Pesanan berhasil dibuat.', invoices));
    }
    catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.checkDelivery = async (req, res) => {
    try {
        const { origin, destination, weight, courier } = req.body;
        const config = {
            method: 'post',
            url: `${process.env.RAJAONGKIR_URL}/starter/cost`,
            headers: {
                key: process.env.RAJAONGKIR_DEV_KEY,
                'content-type': 'application/x-www-form-urlencoded;charset=utf-8'
            },
            data: qs.stringify({
                origin: origin, // static city_id palembang 
                destination: destination,
                weight: weight,
                courier: courier
            })
        }
        const rajaongkir = await Axios.request(config);

        res.json(rajaongkir.data.rajaongkir);
    }
    catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.confirm = async (req, res) => {
    try {
        const { transaction_id, status } = req.body;

        await serviceCrud.update(Invoice, { status }, {
            where: {
                id: transaction_id
            }
        });

        res.json({ message: 'Pembayaran berhasil dikonfirmasi.' });
    }
    catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.uploadProofPayment = async (req, res) => {
    try {
        const { transaction_id, proof_payment } = req.body;

        await serviceCrud.update(Invoice, { proof_payment }, {
            where: {
                id: transaction_id
            }
        });

        res.json({ message: 'Menunggu konfirmasi pembayaran.' });
    }
    catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}

exports.updateReceiptNumber = async (req, res) => {
    try {
        const { transaction_id, receipt_number } = req.body;

        await serviceCrud.update(Invoice, { receipt_number }, {
            where: {
                id: transaction_id
            }
        });

        res.json({ message: 'Success.' });
    }
    catch (err) {
        Sentry.captureException(err);
        res.status(500).json(errorResponse(err));
    }
}