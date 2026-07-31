// Import any other script files here, e.g.:
// import * as myModule from "./mymodule.js";

const GLOW_SPRITE_NAMES = ["mavi", "yesil", "beyaz", "sari", "mor"];
const glowCopies = new WeakMap();
const waterSparkles = new WeakMap();
const WATER_SPARKLE_COUNT = 10;
let glowTime = 0;

runOnStartup(async runtime =>
{
	// Code to run on the loading screen.
	// Note layouts, objects etc. are not yet available.
	
	runtime.addEventListener("beforeprojectstart", () => OnBeforeProjectStart(runtime));
});

async function OnBeforeProjectStart(runtime)
{
	// Code to run just before 'On start of layout' on
	// the first layout. Loading has finished and initial
	// instances are created and available to use here.
	
	runtime.addEventListener("tick", () => Tick(runtime));
}

function CreateGlowCopy(objectType, source, phase)
{
	const glow = objectType.createInstance(source.layer.name, source.x, source.y);

	glow._isGlowCopy = true;
	glow._glowPhase = phase;
	glow.isCollisionEnabled = false;
	glow.blendMode = "additive";
	glow.moveAdjacentToInstance(source, false);

	if ("animationName" in source && "setAnimation" in glow)
	{
		glow.setAnimation(source.animationName, "current-frame");
		glow.stopAnimation();
	}

	source.addEventListener("destroy", event =>
	{
		if (!event.isEndingLayout)
			glow.destroy();
	});

	glowCopies.set(source, glow);
	return glow;
}

function UpdateGlow(source, glow)
{
	const wave = (Math.sin(glowTime * 3.2 + glow._glowPhase) + 1) / 2;
	const scale = 1.10 + wave * 0.08;

	glow.x = source.x;
	glow.y = source.y;
	glow.angle = source.angle;
	glow.width = source.width * scale;
	glow.height = source.height * scale;
	glow.opacity = source.opacity * (0.14 + wave * 0.18);
	glow.isVisible = source.isVisible;

	if ("animationFrame" in source && "animationFrame" in glow)
		glow.animationFrame = source.animationFrame;
}

function PseudoRandom01(seed)
{
	const value = Math.sin(seed * 12.9898) * 43758.5453;
	return value - Math.floor(value);
}

function CreateWaterSparkles(runtime, bowl)
{
	const sparkleType = runtime.objects.beyaz;

	if (!sparkleType)
		return [];

	const sparkles = [];

	for (let i = 0; i < WATER_SPARKLE_COUNT; i++)
	{
		const x = PseudoRandom01(i + 1) * 2 - 1;
		const maxY = Math.sqrt(Math.max(0, 1 - x * x));
		const y = (PseudoRandom01(i + 21) * 2 - 1) * maxY;
		const phase = PseudoRandom01(i + 41) * Math.PI * 2;
		const speed = 1.5 + PseudoRandom01(i + 61) * 2;
		const size = 12 + PseudoRandom01(i + 81) * 15;
		const drift = 0.015 + PseudoRandom01(i + 101) * 0.025;
		const armAngle = PseudoRandom01(i + 121) * Math.PI;

		const horizontal = sparkleType.createInstance(bowl.layer.name, bowl.x, bowl.y);
		const vertical = sparkleType.createInstance(bowl.layer.name, bowl.x, bowl.y);

		for (const arm of [horizontal, vertical])
		{
			arm._isWaterSparkle = true;
			arm.isCollisionEnabled = false;
			arm.blendMode = "additive";
			arm.stopAnimation();
			arm.moveAdjacentToInstance(bowl, true);
		}

		sparkles.push({
			horizontal,
			vertical,
			x,
			y,
			phase,
			speed,
			size,
			drift,
			armAngle
		});
	}

	bowl.addEventListener("destroy", event =>
	{
		if (event.isEndingLayout)
			return;

		for (const sparkle of sparkles)
		{
			sparkle.horizontal.destroy();
			sparkle.vertical.destroy();
		}
	});

	waterSparkles.set(bowl, sparkles);
	return sparkles;
}

function UpdateWaterSparkles(bowl, sparkles)
{
	const waterCenterY = bowl.y - bowl.height * 0.07;
	const radiusX = bowl.width * 0.36;
	const radiusY = bowl.height * 0.135;

	for (const sparkle of sparkles)
	{
		const pulse = Math.max(0, Math.sin(glowTime * sparkle.speed + sparkle.phase));
		const shimmer = pulse * pulse;
		const driftX = Math.sin(glowTime * 0.55 + sparkle.phase) * sparkle.drift;
		const driftY = Math.cos(glowTime * 0.4 + sparkle.phase) * sparkle.drift;
		const x = bowl.x + (sparkle.x + driftX) * radiusX;
		const y = waterCenterY + (sparkle.y + driftY) * radiusY;
		const longArm = sparkle.size * (0.75 + shimmer * 0.65);
		const thinArm = Math.max(2, sparkle.size * 0.12);
		const opacity = bowl.opacity * shimmer * 0.72;

		for (const arm of [sparkle.horizontal, sparkle.vertical])
		{
			arm.x = x;
			arm.y = y;
			arm.opacity = opacity;
			arm.isVisible = bowl.isVisible;
		}

		sparkle.horizontal.width = longArm;
		sparkle.horizontal.height = thinArm;
		sparkle.horizontal.angle = bowl.angle + sparkle.armAngle;

		sparkle.vertical.width = thinArm;
		sparkle.vertical.height = longArm;
		sparkle.vertical.angle = bowl.angle + sparkle.armAngle;
	}
}

function Tick(runtime)
{
	glowTime += runtime.dt;

	for (let colorIndex = 0; colorIndex < GLOW_SPRITE_NAMES.length; colorIndex++)
	{
		const objectType = runtime.objects[GLOW_SPRITE_NAMES[colorIndex]];

		if (!objectType)
			continue;

		const instances = objectType.getAllInstances();

		for (const source of instances)
		{
			if (source._isGlowCopy || source._isWaterSparkle)
				continue;

			let glow = glowCopies.get(source);

			if (!glow)
				glow = CreateGlowCopy(objectType, source, colorIndex * 0.7);

			UpdateGlow(source, glow);
		}
	}

	const bowlType = runtime.objects.kase;

	if (!bowlType)
		return;

	for (const bowl of bowlType.getAllInstances())
	{
		let sparkles = waterSparkles.get(bowl);

		if (!sparkles)
			sparkles = CreateWaterSparkles(runtime, bowl);

		UpdateWaterSparkles(bowl, sparkles);
	}
}
