const { DataTypes } = require('sequelize')

module.exports = {
  up: async (queryInterface) => {
    await queryInterface.addColumn('attachments', 'url', {
      type: DataTypes.STRING(2048),
      allowNull: true,
    })
    // Links are also stored as the name, and shared links are often long
    await queryInterface.changeColumn('attachments', 'original_name', {
      type: DataTypes.STRING(2048),
      allowNull: true,
    })
  },
  // Keeps original_name at 2048, since narrowing it back fails once longer names exist
  down: async (queryInterface) => {
    await queryInterface.removeColumn('attachments', 'url')
  },
}
