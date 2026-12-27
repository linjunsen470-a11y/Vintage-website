import type { MigrationInterface, QueryRunner } from "typeorm";

export class BaleSpecs1798380200705 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(
      'ALTER TABLE "product_variant" ADD "customFieldsBalecategory" varchar(255), ADD "customFieldsDefectnotes" text',
    );
    await db.query(`UPDATE "product_variant" SET "customFieldsBalecategory" =
      CASE WHEN sku LIKE 'RTG-HD-%' THEN 'hoodies'
           WHEN sku LIKE 'RTG-TR-%' THEN 'trousers'
           WHEN sku LIKE 'RTG-MX-%' THEN 'mixed' END
      WHERE sku LIKE 'RTG-%'`);
  }
  async down(db: QueryRunner) {
    await db.query(
      'ALTER TABLE "product_variant" DROP COLUMN "customFieldsBalecategory", DROP COLUMN "customFieldsDefectnotes"',
    );
  }
}
