import {
  Model,
  type InferAttributes,
  type InferCreationAttributes,
  DataTypes,
  UUIDV4,
} from 'sequelize'

import { sequelize } from '../connection.ts'

class Attachment extends Model<
  InferAttributes<Attachment>,
  InferCreationAttributes<Attachment>
> {
  declare id: string

  declare thesisId: string

  declare filename: string | null

  declare originalname: string

  declare mimetype: string | null

  declare url?: string | null

  declare label: string

  declare milestone?: number | null
}

Attachment.init(
  {
    id: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: UUIDV4,
      primaryKey: true,
    },
    thesisId: {
      type: DataTypes.STRING,
      allowNull: false,
      references: {
        model: 'theses',
        key: 'id',
      },
      onDelete: 'CASCADE',
    },
    filename: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'file_name',
    },
    originalname: {
      type: DataTypes.STRING(2048),
      allowNull: true,
      field: 'original_name',
    },
    mimetype: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'mime_type',
    },
    label: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    url: {
      type: DataTypes.STRING(2048),
      allowNull: true,
    },
    milestone: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
  },
  {
    underscored: true,
    sequelize,
  }
)

export default Attachment
