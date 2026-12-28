const express = require("express");
const router = express.Router();
const c = require("../controllers/habitController");
const { protect } = require("../middleware/auth");

router.use(protect);
router.route("/").get(c.getBoard).post(c.createHabits);
router.put("/order", c.reorderHabits); // before "/:id"
router.put("/days/:date", c.updateDay);
router.route("/:id").put(c.updateHabit).delete(c.deleteHabit);

module.exports = router;
