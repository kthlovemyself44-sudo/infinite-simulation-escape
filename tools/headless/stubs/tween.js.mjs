const T = function () { return new Proxy(this, { get: (t, k) => k === "then" ? undefined : () => T.prototype._self }); };
const self = new Proxy(function(){}, { get: (t,k) => k === "then" ? undefined : self, apply: () => self, construct: () => self });
export default { Tween: function () { return self; }, Easing: self, update() {}, removeAll() {}, Interpolation: self };
