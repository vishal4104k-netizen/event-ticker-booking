-- AlterTable
ALTER TABLE "events" ADD COLUMN     "max_seats_per_user" INTEGER NOT NULL DEFAULT 10,
ADD COLUMN     "min_seats_per_booking" INTEGER NOT NULL DEFAULT 6;
