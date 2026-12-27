from marshmallow import Schema, fields, validate


class VerificationRequestCreateSchema(Schema):
    attestation_accepted = fields.Boolean(required=True)
    consent_version = fields.String(load_default="v1", validate=validate.Length(max=32))


class VerificationRequestUpdateSchema(Schema):
    id_document_ref = fields.String(validate=validate.Length(max=512))
    selfie_ref = fields.String(validate=validate.Length(max=512))
    attestation_accepted = fields.Boolean()
    consent_version = fields.String(validate=validate.Length(max=32))


class VerificationRequestSchema(Schema):
    id = fields.String()
    model_id = fields.String()
    kind = fields.String()
    status = fields.String()
    reference_code = fields.String()
    id_document_ref = fields.String(allow_none=True)
    selfie_ref = fields.String(allow_none=True)
    attestation_accepted = fields.Boolean()
    consent_version = fields.String(allow_none=True)
    reviewed_at = fields.DateTime(allow_none=True)
    decision_note = fields.String(allow_none=True)
    expires_at = fields.DateTime(allow_none=True)
    created_at = fields.DateTime()
    updated_at = fields.DateTime()


class VerificationUploadSignSchema(Schema):
    kind = fields.String(required=True, validate=validate.OneOf(["id_document", "selfie"]))
    filename = fields.String(required=True, validate=validate.Length(min=1, max=255))
    content_type = fields.String(required=True, validate=validate.Length(min=1, max=120))


class VerificationUploadSignResponseSchema(Schema):
    upload_url = fields.String()
    method = fields.String()
    headers = fields.Dict()
    storage_key = fields.String()
    expires_in = fields.Integer()
