export interface Example {
  id: string;
  title: string;
  code: string;
  stdin?: string;
}

export const EXAMPLES: Example[] = [
  {
    id: "aliasing",
    title: "Names point to objects (aliasing)",
    code: `a = [1, 2]
b = a          # no copy: a second name for the same list
b.append(3)
print(a)       # what do you predict?

c = a.copy()   # a real copy
c.append(4)
print(a, c)
`,
  },
  {
    id: "rebind",
    title: "Rebind vs mutate",
    code: `x = 10
y = x
x = x + 1      # ints are immutable: x points to a NEW object

nums = [10]
alias = nums
nums += [11]   # lists are mutable: the same object changes
print(y, alias)
`,
  },
  {
    id: "function",
    title: "Function calls and frames",
    code: `def area(width, height):
    result = width * height
    return result

def describe(w, h):
    a = area(w, h)
    return f"{w} x {h} = {a}"

print(describe(3, 4))
`,
  },
  {
    id: "recursion",
    title: "Recursion: the call stack grows",
    code: `def factorial(n):
    if n <= 1:
        return 1
    return n * factorial(n - 1)

print(factorial(4))
`,
  },
  {
    id: "default",
    title: "Trap: mutable default argument",
    code: `def add_item(item, bucket=[]):
    bucket.append(item)
    return bucket

first = add_item("apple")
second = add_item("pear")   # surprise?
print(first, second, first is second)
`,
  },
  {
    id: "copy2d",
    title: "Trap: [[0] * 3] * 3",
    code: `grid = [[0] * 3] * 3    # three names for ONE inner list
grid[0][0] = 1
print(grid)

good = [[0] * 3 for _ in range(3)]
good[0][0] = 1
print(good)
`,
  },
  {
    id: "generator",
    title: "Generators pause and resume",
    code: `def countdown(n):
    while n > 0:
        yield n
        n -= 1

gen = countdown(3)
print(next(gen))
print(next(gen))
for value in gen:
    print("loop got", value)
`,
  },
  {
    id: "closure",
    title: "Closures remember",
    code: `def make_counter():
    count = 0
    def increment():
        nonlocal count
        count += 1
        return count
    return increment

counter = make_counter()
counter()
counter()
print(counter())
`,
  },
  {
    id: "linked",
    title: "Classes: a linked list",
    code: `class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next

head = None
for v in [3, 2, 1]:
    head = Node(v, head)

node = head
while node:
    print(node.value)
    node = node.next
`,
  },
  {
    id: "inherit",
    title: "Classes, inheritance and method lookup",
    code: `class Animal:
    def __init__(self, name):
        self.name = name

    def speak(self):
        return "..."

    def intro(self):
        return f"{self.name} says {self.speak()}"


class Dog(Animal):
    def speak(self):          # overrides Animal.speak
        return "Woof"


rex = Dog("Rex")
print(rex.intro())           # intro comes from Animal, speak from Dog
`,
  },
  {
    id: "oop-tour",
    title: "OOP tour: abstract class, inheritance, super(), polymorphism",
    code: `from abc import ABC, abstractmethod


class Shape(ABC):               # a contract: every shape must have area()
    @abstractmethod
    def area(self):
        pass

    def describe(self):
        return f"{self.name}: area {self.area()}"


class Rect(Shape):
    def __init__(self, w, h):
        self.name = "rect"
        self.w = w
        self.h = h

    def area(self):
        return self.w * self.h


class Square(Rect):              # a square is a rect with equal sides
    def __init__(self, side):
        super().__init__(side, side)
        self.name = "square"


class Circle(Shape):
    def __init__(self, r):
        self.name = "circle"
        self._r = r              # "private": stays inside the object

    def area(self):
        return round(3.14 * self._r ** 2, 1)


try:
    s = Shape()                  # Python refuses: area() has no body
except TypeError as e:
    print("refused:", e)

shapes = [Rect(2, 3), Square(2), Circle(1)]
for shape in shapes:
    print(shape.describe())      # one message, three answers
`,
  },
  {
    id: "dict",
    title: "Counting with a dict",
    code: `words = "the cat and the hat".split()
counts = {}
for w in words:
    counts[w] = counts.get(w, 0) + 1
print(counts)
`,
  },
  {
    id: "exception",
    title: "Exceptions unwind the stack",
    code: `def parse(text):
    return int(text)

def total(items):
    s = 0
    for item in items:
        s += parse(item)
    return s

try:
    total(["1", "2", "three"])
except ValueError as err:
    print("caught:", err)
`,
  },
  {
    id: "input",
    title: "Reading input()",
    stdin: "Ada\n36",
    code: `name = input("Name? ")
age = int(input("Age? "))
print(f"{name} will be {age + 1} next year")
`,
  },
];
